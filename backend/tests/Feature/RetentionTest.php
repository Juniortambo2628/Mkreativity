<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\LicenceVersion;
use App\Models\Signature;
use App\Models\User;
use App\Privacy\PeopleEraser;
use App\Signing\LicenceNumber;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Okjt\Kit\Privacy\ErasureRequest;
use Tests\TestCase;

/** How long things are kept, and the nightly clean-up (okjt:retention). */
class RetentionTest extends TestCase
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
        $this->putJson('/api/brief', ['purpose' => 'Example: adverts', 'kind' => 'Photo shoot', 'shoot_on' => '2027-01-03',
            'platforms' => ['Instagram'], 'countries' => ['Kenya'], 'usage_starts_on' => '2027-01-01', 'usage_ends_on' => '2027-06-30'], $this->h)->assertOk();
        $this->postJson('/api/people', ['name' => 'Coastal Linen', 'part' => 'brand', 'email' => 'brand@example.com', 'day_rate' => 0, 'usage_fee' => 0], $this->h)->assertCreated();
        $this->postJson('/api/people', ['name' => 'Achieng O.', 'part' => 'model', 'media' => ['photo'], 'email' => 'achieng@example.com', 'phone' => '0712 345 678', 'day_rate' => 15000, 'usage_fee' => 10000], $this->h)->assertCreated();
        $this->postJson('/api/licence', [], $this->h)->assertCreated();
        $this->app['auth']->forgetGuards();
        $version = LicenceVersion::withoutGlobalScopes()->latest('id')->first();
        foreach ($version->terms['people'] as $p) {
            Signature::withoutGlobalScopes()->forceCreate([
                'job_id' => $version->job_id, 'licence_version_id' => $version->id, 'job_person_id' => $p['ref'],
                'name' => $p['name'], 'part' => $p['part'], 'email' => 'someone@example.com',
                'document' => '{"x":1}', 'document_sha256' => hash('sha256', '{"x":1}'), 'method' => 'email_code',
                'verified_at' => now(), 'signed_at' => now(), 'ip' => '192.0.2.1', 'user_agent' => 'Example', 'device' => 'Phone',
            ]);
        }
    }

    private function retention(): void
    {
        $this->artisan('okjt:retention')->assertSuccessful();
    }

    public function test_a_signed_licence_keeps_its_people_until_seven_years_after_it_ends(): void
    {
        // It ends on 30 June 2027 (Kenyan days): kept through 30 June 2034.
        $this->travelTo(Carbon::parse('2034-06-30 23:30', 'Africa/Nairobi'));
        $this->retention();
        $this->assertSame(0, DB::table('signatures')->where('name', PeopleEraser::REMOVED)->count());
        $this->assertSame('achieng@example.com', DB::table('job_people')->where('part', 'model')->value('email'));

        $this->travelTo(Carbon::parse('2034-07-01 00:30', 'Africa/Nairobi'));
        $this->retention();
        foreach (DB::table('signatures')->get() as $s) {
            $this->assertSame([PeopleEraser::REMOVED, '', '', null, null, null], [$s->name, $s->email, $s->document, $s->ip, $s->user_agent, $s->device]);
            $this->assertSame(hash('sha256', '{"x":1}'), $s->document_sha256, 'the fingerprint of what was signed stays');
            $this->assertNotNull($s->signed_at);
        }
        $version = LicenceVersion::withoutGlobalScopes()->first();
        $this->assertSame([PeopleEraser::REMOVED, PeopleEraser::REMOVED], array_column($version->terms['people'], 'name'));
        $this->assertSame([15000], array_values(array_filter(array_column($version->terms['people'], 'day_rate'))), 'the fees stay');
        $person = DB::table('job_people')->where('part', 'model')->first();
        $this->assertSame([PeopleEraser::REMOVED, null, null], [$person->name, $person->email, $person->phone]);
        $this->assertFalse(DB::table('revisions')->where('after', 'like', '%achieng%')->exists());

        // The licence check still answers for the number, with no names.
        $this->getJson('/api/licences/'.LicenceNumber::for($version))->assertOk()
            ->assertJsonPath('data.status', 'ended')->assertJsonPath('data.people.signed', 2)
            ->assertJsonMissing(['name' => 'Coastal Linen']);

        // Once done, nothing is due.
        $this->artisan('okjt:retention --dry-run')->doesntExpectOutputToContain('signed licences')->assertSuccessful();
    }

    public function test_a_replaced_version_is_kept_as_long_as_the_one_that_replaced_it(): void
    {
        $this->actingAs($this->owner, 'sanctum')->putJson('/api/brief', ['purpose' => 'Example: adverts', 'kind' => 'Photo shoot', 'shoot_on' => '2027-01-03',
            'platforms' => ['Instagram'], 'countries' => ['Kenya'], 'usage_starts_on' => '2027-01-01', 'usage_ends_on' => '2030-06-30'], $this->h)->assertOk();
        $this->postJson('/api/licence', [], $this->h)->assertCreated();

        $this->travelTo(Carbon::parse('2035-01-01 09:00', 'Africa/Nairobi'));
        $this->retention();
        $this->assertSame(0, DB::table('signatures')->where('name', PeopleEraser::REMOVED)->count());

        $this->travelTo(Carbon::parse('2037-07-01 09:00', 'Africa/Nairobi'));
        $this->retention();
        $this->assertSame(2, DB::table('signatures')->where('name', PeopleEraser::REMOVED)->count());
    }

    public function test_someone_who_asked_to_be_deleted_hears_how_long_their_signature_is_kept(): void
    {
        $admin = User::create(['name' => 'Admin', 'email' => 'admin@example.com', 'password' => 'secret-password']);
        $admin->forceFill(['is_superadmin' => true])->save();
        $this->postJson('/api/erasure-requests', ['name' => 'Achieng', 'email' => 'achieng@example.com'])->assertCreated();
        $id = ErasureRequest::latest('id')->value('id');
        $this->actingAs($admin, 'sanctum')->postJson("/api/admin/privacy/erasure-requests/{$id}/complete", ['action' => 'erase'])->assertOk();
        $this->assertStringContainsString('until seven years after the licence ends', ErasureRequest::find($id)->outcome);
    }

    public function test_old_history_codes_and_messages_go_and_the_admin_page_lists_every_rule(): void
    {
        DB::table('okjt_message_log')->insert(['channel' => 'sms', 'recipient' => '0712345678', 'event' => 'x', 'body' => 'Example', 'status' => 'sent', 'created_at' => now()->subDays(400), 'updated_at' => now()]);
        DB::table('revisions')->update(['created_at' => now()->subDays(181)]);
        $this->travelTo(now()->addDays(2));
        DB::table('login_codes')->insert(['user_id' => $this->owner->id, 'code_hash' => 'x', 'expires_at' => now(), 'created_at' => now()->subDays(2), 'updated_at' => now()]);

        $this->retention();
        $this->assertSame(0, DB::table('okjt_message_log')->count());
        $this->assertSame(0, DB::table('revisions')->count());
        $this->assertSame(0, DB::table('login_codes')->count());

        $admin = User::create(['name' => 'Admin', 'email' => 'admin@example.com', 'password' => 'secret-password']);
        $admin->forceFill(['is_superadmin' => true])->save();
        $this->actingAs($admin, 'sanctum')->getJson('/api/admin/privacy')->assertOk()
            ->assertJsonPath('data.retention.0.label', 'People’s details on signed licences')
            ->assertJsonPath('data.retention.0.period', '7 years after the licence ends')
            ->assertJsonPath('data.retention.4.label', 'Reports of misuse from the licence check')
            ->assertJsonPath('data.retention.5.label', 'Dropped shortlist options and their photos')
            ->assertJsonCount(6, 'data.retention');
    }

    public function test_requests_to_delete_are_sent_to_the_team(): void
    {
        $this->assertSame('dev@okjtech.co.ke', config('okjt.privacy.notify_email'));
    }
}
