<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Job;
use App\Models\LicenceVersion;
use App\Models\MisuseReport;
use App\Notifications\MisuseReportNotification;
use App\Privacy\MisuseReportsRetention;
use App\Models\Signature;
use App\Models\User;
use App\Signing\LicenceNumber;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/** The public licence check (/verify): a licence's number, and what anyone with it can see. */
class LicenceCheckTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private array $h;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::parse('2026-12-21 09:00', 'Africa/Nairobi'));
        $this->owner = User::create(['name' => 'Owner', 'email' => 'owner@example.com', 'password' => 'secret-password']);
        $this->owner->forceFill(['email_verified_at' => now()])->save();
        Account::create(['name' => 'Owner'])->members()->attach($this->owner->id, ['role' => 'owner']);
        $slug = $this->actingAs($this->owner, 'sanctum')->postJson('/api/jobs', ['name' => 'Coastal Linen'])->json('data.slug');
        $this->h = ['X-Workspace' => $slug];
        $this->putJson('/api/brief', ['purpose' => 'Example: adverts for the summer collection', 'ai_copies_asked' => true,
            'kind' => 'Photo shoot', 'shoot_on' => '2027-01-03', 'location' => 'Diani', 'brief' => 'The summer lookbook.',
            'platforms' => ['Instagram', 'TikTok'], 'countries' => ['Kenya'],
            'usage_starts_on' => '2027-01-01', 'usage_ends_on' => '2027-06-30', 'paid_promotion' => true, 'exclusive' => false,
        ], $this->h)->assertOk();
        $this->postJson('/api/people', ['name' => 'Coastal Linen', 'part' => 'brand', 'email' => 'brand@example.com', 'day_rate' => 0, 'usage_fee' => 0], $this->h)->assertCreated();
        $this->postJson('/api/people', ['name' => 'Achieng O.', 'part' => 'model', 'media' => ['photo'], 'email' => 'achieng@example.com', 'day_rate' => 15000, 'usage_fee' => 10000], $this->h)->assertCreated();
        $this->postJson('/api/people', ['name' => 'Nia W.', 'part' => 'crew', 'email' => 'nia@example.com', 'phone' => '0712 345 902', 'day_rate' => 30000, 'usage_fee' => 7000], $this->h)->assertCreated();
    }

    private function version(): LicenceVersion
    {
        $this->actingAs($this->owner, 'sanctum')->postJson('/api/licence', [], $this->h)->assertCreated();
        $this->app['auth']->forgetGuards();

        return LicenceVersion::withoutGlobalScopes()->latest('id')->first();
    }

    /** A signature as signing leaves it (the signing flow itself is SigningTest's). */
    private function sign(LicenceVersion $version, int $index, ?bool $aiCopies = null): void
    {
        $p = $version->terms['people'][$index];
        Signature::withoutGlobalScopes()->forceCreate([
            'job_id' => $version->job_id, 'licence_version_id' => $version->id, 'job_person_id' => $p['ref'],
            'name' => $p['name'], 'part' => $p['part'], 'email' => strtolower(strtok($p['name'], ' ')).'@example.com',
            'document' => '{}', 'document_sha256' => str_repeat('a', 64), 'method' => 'email_code',
            'verified_at' => now(), 'signed_at' => now(), 'ai_copies' => $aiCopies,
        ]);
    }

    private function check(string $number)
    {
        return $this->getJson('/api/licences/'.rawurlencode($number));
    }

    public function test_a_licence_has_a_number_from_its_fingerprint_and_can_be_looked_up_however_it_is_typed(): void
    {
        $version = $this->version();
        $number = LicenceNumber::for($version);
        $this->assertMatchesRegularExpression('/^MKR-[0-9A-F]{5}-[0-9A-F]{5}$/', $number);
        $this->assertSame(strtoupper(substr($version->sha256, 0, 10)), str_replace(['MKR-', '-'], '', $number));

        foreach ([$number, strtolower($number), str_replace('-', ' ', $number), substr($number, 4)] as $typed) {
            $this->check($typed)->assertOk()->assertJsonPath('data.number', $number)->assertJsonPath('data.fingerprint', $version->sha256);
        }
        foreach (['MKR-00000-00000', 'MKR-53BF5', 'nonsense', '%25'] as $typed) {
            $this->check($typed)->assertNotFound()
                ->assertJsonPath('message', 'There’s no licence with that number. Check it against the one you were given, letter by letter.');
        }
    }

    public function test_it_shows_the_usage_and_the_parties_and_no_personal_details(): void
    {
        $version = $this->version();
        $this->sign($version, 1, true);
        $res = $this->check(LicenceNumber::for($version))->assertOk()
            ->assertJsonPath('data.status', 'unsigned')
            ->assertJsonPath('data.version', 1)
            ->assertJsonPath('data.parties', [['part' => 'brand', 'name' => 'Coastal Linen']])
            ->assertJsonPath('data.work.platforms', ['Instagram', 'TikTok'])
            ->assertJsonPath('data.work.usage_ends_on', '2027-06-30')
            ->assertJsonPath('data.people', ['parts' => ['brand' => 1, 'model' => 1, 'crew' => 1], 'total' => 3, 'signed' => 1])
            ->assertJsonPath('data.ai_copies', ['asked' => true, 'yes' => 1])
            ->assertJsonPath('data.draft_wording', true);

        $body = $res->getContent();
        foreach (['Achieng', 'Nia', 'example.com', '15000', '30000', '902', 'Diani', 'summer lookbook', 'adverts for'] as $private) {
            $this->assertStringNotContainsString($private, $body, "the check shows {$private}");
        }
    }

    public function test_it_says_whether_the_licence_is_in_force(): void
    {
        $v1 = $this->version();
        $number = LicenceNumber::for($v1);
        $this->sign($v1, 0);
        $this->sign($v1, 1, false);
        $this->check($number)->assertJsonPath('data.status', 'unsigned');

        $this->sign($v1, 2);
        $this->check($number)->assertJsonPath('data.status', 'not_started')->assertJsonPath('data.people.signed', 3);
        $this->travelTo(Carbon::parse('2027-01-01 00:30', 'Africa/Nairobi')); // a Kenyan day, though it's still 31 December in UTC
        $this->check($number)->assertJsonPath('data.status', 'valid')->assertJsonPath('data.ai_copies.yes', 0);
        $this->travelTo(Carbon::parse('2027-06-30 23:00', 'Africa/Nairobi'));
        $this->check($number)->assertJsonPath('data.status', 'valid');
        $this->travelTo(Carbon::parse('2027-07-01 08:00', 'Africa/Nairobi'));
        $this->check($number)->assertJsonPath('data.status', 'ended');

        // A new version replaces it: the old number says so, the new one has its own.
        $this->travelTo(Carbon::parse('2027-03-01 08:00', 'Africa/Nairobi'));
        $this->actingAs($this->owner, 'sanctum')->putJson('/api/brief', ['usage_ends_on' => '2027-12-31'], $this->h)->assertOk();
        $v2 = $this->version();
        $this->check($number)->assertJsonPath('data.status', 'replaced');
        $this->check(LicenceNumber::for($v2))->assertJsonPath('data.status', 'unsigned')->assertJsonPath('data.version', 2);
    }

    public function test_someone_taken_off_the_job_after_signing_still_counts_as_signed(): void
    {
        $version = $this->version();
        foreach ([0, 1, 2] as $i) {
            $this->sign($version, $i);
        }
        $this->travelTo(Carbon::parse('2027-02-01 08:00', 'Africa/Nairobi'));
        $this->actingAs($this->owner, 'sanctum')->deleteJson('/api/people/'.$version->terms['people'][2]['ref'], [], $this->h)->assertOk();
        $this->app['auth']->forgetGuards();
        $this->assertNull(Signature::withoutGlobalScopes()->where('name', 'Nia W.')->value('job_person_id'));

        // Taking someone off changes the plan, but the signed version stands until a new one is made.
        $this->check(LicenceNumber::for($version))->assertJsonPath('data.status', 'valid')->assertJsonPath('data.people.signed', 3);
    }

    public function test_a_suspended_job_has_no_licence_to_check(): void
    {
        $version = $this->version();
        Job::where('id', $version->job_id)->update(['status' => 'suspended']);
        $this->check(LicenceNumber::for($version))->assertNotFound();
    }

    public function test_someone_reports_misuse_and_only_the_jobs_owners_hear(): void
    {
        Notification::fake();
        $version = $this->version();
        $editor = User::create(['name' => 'Editor', 'email' => 'editor@example.com', 'password' => 'secret-password']);
        $editor->setRoleIn(Job::find($version->job_id), 'editor');
        $number = LicenceNumber::for($version);

        $this->postJson("/api/licences/{$number}/reports", ['where' => 'https://example.com/billboard', 'note' => 'Example: a billboard on Mombasa Road.', 'email' => 'reporter@example.com'])
            ->assertCreated()->assertJsonPath('message', 'Thank you. The job’s owners have it, and they’ll take it from here.');

        $report = MisuseReport::sole();
        $this->assertSame([$version->job_id, $version->id, 'reporter@example.com'], [$report->job_id, $report->licence_version_id, $report->email]);
        Notification::assertSentTo($this->owner, MisuseReportNotification::class, function ($n) use ($number) {
            $mail = implode("\n", $n->toMail($this->owner)->introLines);

            return $n->number === $number && $n->status === 'unsigned' && str_contains($mail, 'https://example.com/billboard')
                && str_contains($mail, 'reporter@example.com') && str_contains($mail, 'shouldn’t be running');
        });
        Notification::assertNotSentTo($editor, MisuseReportNotification::class);
        // The dashboard's bell says where, never who reported it.
        $bell = \DB::table('notifications')->where('type', 'MisuseReported')->value('data');
        $this->assertStringContainsString('billboard', $bell);
        $this->assertStringNotContainsString('reporter@', $bell);
    }

    public function test_a_report_needs_where_and_a_real_licence(): void
    {
        Notification::fake();
        $number = LicenceNumber::for($this->version());
        $this->postJson("/api/licences/{$number}/reports", ['note' => 'Seen it'])->assertStatus(422)
            ->assertJsonPath('errors.where.0', 'Say where you saw it: a link, or the place and the day.');
        $this->postJson('/api/licences/MKR-00000-00000/reports', ['where' => 'Somewhere'])->assertNotFound();
        $this->assertSame(0, MisuseReport::count());
        Notification::assertNothingSent();
    }

    public function test_reports_are_deleted_after_a_year(): void
    {
        Notification::fake();
        $number = LicenceNumber::for($this->version());
        $this->postJson("/api/licences/{$number}/reports", ['where' => 'Example: a poster'])->assertCreated();
        $this->assertSame(0, (new MisuseReportsRetention)->due());
        $this->travel(366)->days();
        $this->assertSame(1, (new MisuseReportsRetention)->purge());
        $this->assertSame(0, MisuseReport::count());
    }
}
