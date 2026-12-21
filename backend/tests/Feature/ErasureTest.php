<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Job;
use App\Models\JobPerson;
use App\Models\LicenceVersion;
use App\Models\Signature;
use App\Models\User;
use App\Privacy\PeopleEraser;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Okjt\Kit\Privacy\ErasureRequest;
use Tests\TestCase;

/** Someone asks for their details to be deleted, and the people who run Mkreativity do it. */
class ErasureTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $admin;

    private array $h;

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner = User::create(['name' => 'Owner', 'email' => 'owner@example.com', 'password' => 'secret-password']);
        $this->owner->forceFill(['email_verified_at' => now()])->save();
        Account::create(['name' => 'Owner'])->members()->attach($this->owner->id, ['role' => 'owner']);
        $this->admin = User::create(['name' => 'Admin', 'email' => 'admin@example.com', 'password' => 'secret-password']);
        $this->admin->forceFill(['email_verified_at' => now(), 'is_superadmin' => true])->save();

        $slug = $this->actingAs($this->owner, 'sanctum')->postJson('/api/jobs', ['name' => 'Coastal Linen'])->json('data.slug');
        $this->h = ['X-Workspace' => $slug];
        $this->putJson('/api/brief', ['purpose' => 'Example: adverts', 'kind' => 'Photo shoot', 'shoot_on' => '2027-01-03',
            'platforms' => ['Instagram'], 'countries' => ['Kenya'], 'usage_starts_on' => '2027-01-01', 'usage_ends_on' => '2027-06-30'], $this->h)->assertOk();
        $this->postJson('/api/people', ['name' => 'Coastal Linen', 'part' => 'brand', 'email' => 'brand@example.com', 'day_rate' => 0, 'usage_fee' => 0], $this->h)->assertCreated();
        $this->postJson('/api/people', ['name' => 'Achieng O.', 'part' => 'model', 'media' => ['photo'], 'email' => 'Achieng@example.com', 'phone' => '0712 345 678', 'day_rate' => 15000, 'usage_fee' => 10000], $this->h)->assertCreated();
        $this->postJson('/api/people', ['name' => 'Nia W.', 'part' => 'crew', 'email' => 'nia@example.com', 'phone' => '0712 345 902', 'day_rate' => 30000, 'usage_fee' => 7000], $this->h)->assertCreated();
        // Achieng changes her phone: the history now holds both numbers.
        $achieng = $this->person('Achieng O.');
        $this->putJson('/api/people/'.$achieng->id, ['name' => 'Achieng O.', 'part' => 'model', 'media' => ['photo'], 'email' => 'Achieng@example.com', 'phone' => '0712 345 679', 'day_rate' => 15000, 'usage_fee' => 10000], $this->h)->assertOk();
        $achieng->refresh()->forceFill(['mpesa_number' => '0799 000 111'])->save();
        DB::table('job_briefs')->where('job_id', $achieng->job_id)->update(['on_set_contact_id' => $achieng->id]);
        $this->app['auth']->forgetGuards();
    }

    private function person(string $name): JobPerson
    {
        return JobPerson::withoutGlobalScopes()->where('name', $name)->firstOrFail();
    }

    private function ask(array $body)
    {
        return $this->postJson('/api/erasure-requests', $body);
    }

    private function erase(int $id)
    {
        return $this->actingAs($this->admin, 'sanctum')->postJson("/api/admin/privacy/erasure-requests/{$id}/complete", ['action' => 'erase']);
    }

    public function test_anyone_can_ask_without_signing_in_and_only_the_people_who_run_mkreativity_see_it(): void
    {
        $this->ask(['name' => 'Achieng', 'email' => 'achieng@example.com'])->assertCreated()->assertJsonPath('data.received', true);
        $this->ask(['name' => 'Someone'])->assertUnprocessable()->assertJsonValidationErrors(['email', 'phone']);

        $this->actingAs($this->owner, 'sanctum')->getJson('/api/admin/privacy')->assertForbidden();
        $this->app['auth']->forgetGuards();
        $this->actingAs($this->admin, 'sanctum')->getJson('/api/admin/privacy')->assertOk()
            ->assertJsonPath('data.requests.0.email', 'achieng@example.com');
    }

    public function test_their_details_go_from_every_job_with_the_history_and_their_account_is_closed(): void
    {
        $achieng = $this->person('Achieng O.');
        $user = User::create(['name' => 'Achieng O.', 'email' => 'achieng@example.com', 'password' => 'secret-password']);
        $user->createToken('mkreativity');
        $user->forceFill(['kra_pin' => 'A123456789B'])->save();
        $achieng->forceFill(['user_id' => $user->id])->save();
        DB::table('okjt_message_log')->insert(['channel' => 'mail', 'recipient' => 'achieng@example.com', 'event' => 'signing.code', 'body' => 'Your code', 'status' => 'sent', 'created_at' => now(), 'updated_at' => now()]);
        $this->assertTrue(DB::table('revisions')->where('subject_id', $achieng->id)->where('after', 'like', '%0712 345 679%')->exists());

        $id = $this->ask(['name' => 'Achieng', 'email' => 'ACHIENG@example.com'])->assertCreated() ? ErasureRequest::latest('id')->value('id') : null;
        $this->erase($id)->assertOk()->assertJsonPath('data.status', 'done');

        $row = DB::table('job_people')->find($achieng->id);
        $this->assertSame(PeopleEraser::REMOVED, $row->name);
        $this->assertNull($row->email);
        $this->assertNull($row->phone);
        $this->assertNull($row->mpesa_number);
        $this->assertNull($row->user_id);
        $this->assertNull(DB::table('users')->where('id', $user->id)->value('kra_pin'));
        $this->assertSame(15000, (int) $row->day_rate, 'the fee stays: the brand still owes it');
        $this->assertNull(DB::table('job_briefs')->where('job_id', $achieng->job_id)->value('on_set_contact_id'));
        $this->assertFalse(DB::table('revisions')->where('subject_id', $achieng->id)->where('subject_type', (new JobPerson)->getMorphClass())->exists());
        $this->assertFalse(DB::table('revisions')->where('after', 'like', '%achieng%')->orWhere('before', 'like', '%achieng%')->exists());

        $user->refresh();
        $this->assertSame(PeopleEraser::REMOVED, $user->name);
        $this->assertStringEndsWith('@erased.invalid', $user->email);
        $this->assertSame(0, $user->tokens()->count());
        $this->assertSame(0, DB::table('okjt_message_log')->count());

        // Nobody else was touched.
        $this->assertSame('nia@example.com', $this->person('Nia W.')->email);
        $this->assertSame('brand@example.com', $this->person('Coastal Linen')->email);

        $outcome = ErasureRequest::find($id)->outcome;
        $this->assertStringContainsString('Their details taken off 1 job', $outcome);
        $this->assertStringContainsString('their account closed', $outcome);
    }

    public function test_a_phone_number_finds_them_however_it_is_written_and_the_m_pesa_number_counts(): void
    {
        $this->ask(['name' => 'Achieng', 'phone' => '+254 712 345 679'])->assertCreated();
        $this->erase(ErasureRequest::latest('id')->value('id'))->assertOk();
        $this->assertSame(PeopleEraser::REMOVED, DB::table('job_people')->where('email', null)->where('part', 'model')->value('name'));

        $this->postJson('/api/erasure-requests', ['name' => 'Nia', 'phone' => '254712345902'])->assertCreated();
        $this->erase(ErasureRequest::latest('id')->value('id'))->assertOk();
        $this->assertSame(0, JobPerson::withoutGlobalScopes()->where('name', 'Nia W.')->count());

        // Someone found only by the M-Pesa number they entered.
        $brand = $this->person('Coastal Linen');
        $brand->forceFill(['mpesa_number' => '0700 111 222'])->save();
        $this->postJson('/api/erasure-requests', ['name' => 'Brand', 'phone' => '0700111222'])->assertCreated();
        $this->erase(ErasureRequest::latest('id')->value('id'))->assertOk();
        $this->assertSame(PeopleEraser::REMOVED, DB::table('job_people')->find($brand->id)->name);
    }

    public function test_what_they_signed_is_kept_as_it_was_and_the_outcome_says_so(): void
    {
        $this->actingAs($this->owner, 'sanctum')->postJson('/api/licence', [], $this->h)->assertCreated();
        $this->app['auth']->forgetGuards();
        $version = LicenceVersion::withoutGlobalScopes()->latest('id')->first();
        $achieng = $this->person('Achieng O.');
        $signature = Signature::withoutGlobalScopes()->forceCreate([
            'job_id' => $version->job_id, 'licence_version_id' => $version->id, 'job_person_id' => $achieng->id,
            'name' => 'Achieng O.', 'part' => 'model', 'email' => 'achieng@example.com',
            'document' => '{"x":1}', 'document_sha256' => hash('sha256', '{"x":1}'), 'method' => 'email_code',
            'verified_at' => now(), 'signed_at' => now(), 'ip' => '192.0.2.1', 'user_agent' => 'Example',
        ]);
        $before = [DB::table('signatures')->find($signature->id), DB::table('licence_versions')->find($version->id)];

        $this->ask(['name' => 'Achieng', 'email' => 'achieng@example.com'])->assertCreated();
        $id = ErasureRequest::latest('id')->value('id');
        $this->erase($id)->assertOk();

        $this->assertEquals($before, [DB::table('signatures')->find($signature->id), DB::table('licence_versions')->find($version->id)]);
        $this->assertStringContainsString('1 signature kept as signed, with its proof record', ErasureRequest::find($id)->outcome);
    }

    public function test_an_owner_erased_leaves_their_jobs_and_says_who_has_no_owner_now(): void
    {
        $this->ask(['name' => 'Owner', 'email' => 'owner@example.com'])->assertCreated();
        $id = ErasureRequest::latest('id')->value('id');
        $this->erase($id)->assertOk();

        $this->assertSame(1, Job::withoutGlobalScopes()->count());
        $this->assertStringContainsString('1 job they ran now has no owner', ErasureRequest::find($id)->outcome);
        $this->postJson('/api/login', ['email' => 'owner@example.com', 'password' => 'secret-password'])->assertStatus(422);
    }

    public function test_someone_we_hold_nothing_about_is_told_so(): void
    {
        $this->ask(['name' => 'Stranger', 'email' => 'stranger@example.com'])->assertCreated();
        $id = ErasureRequest::latest('id')->value('id');
        $this->erase($id)->assertOk();
        $this->assertSame('Nothing else was held about them.', ErasureRequest::find($id)->outcome);
        $this->assertSame(3, JobPerson::withoutGlobalScopes()->where('name', '!=', PeopleEraser::REMOVED)->count());
    }

    public function test_a_report_of_misuse_loses_their_email(): void
    {
        $this->actingAs($this->owner, 'sanctum')->postJson('/api/licence', [], $this->h)->assertCreated();
        $version = LicenceVersion::withoutGlobalScopes()->latest('id')->first();
        DB::table('misuse_reports')->insert(['job_id' => $version->job_id, 'licence_version_id' => $version->id, 'where' => 'Example: a poster',
            'email' => 'Reporter@example.com', 'created_at' => now(), 'updated_at' => now()]);

        $this->ask(['name' => 'Reporter', 'email' => 'reporter@example.com'])->assertCreated();
        $id = ErasureRequest::latest('id')->value('id');
        $this->erase($id)->assertOk();
        $this->assertNull(DB::table('misuse_reports')->value('email'));
        $this->assertSame('Example: a poster', DB::table('misuse_reports')->value('where'));
        $this->assertStringContainsString('Their email taken off 1 report of misuse', ErasureRequest::find($id)->outcome);
    }
}
