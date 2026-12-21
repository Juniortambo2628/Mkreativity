<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Job;
use App\Models\JobPerson;
use App\Models\User;
use App\Privacy\PeopleEraser;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** People you know: adding someone from your other jobs (GET /people/known). */
class KnownPeopleTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private array $first;

    private array $second;

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner = User::create(['name' => 'Owner', 'email' => 'owner@example.com', 'password' => 'secret-password']);
        $this->owner->forceFill(['email_verified_at' => now()])->save();
        Account::create(['name' => 'Owner'])->members()->attach($this->owner->id, ['role' => 'owner']);
        $this->actingAs($this->owner, 'sanctum');
        $this->first = ['X-Workspace' => $this->postJson('/api/jobs', ['name' => 'Coastal Linen'])->json('data.slug')];
        $this->second = ['X-Workspace' => $this->postJson('/api/jobs', ['name' => 'Savannah Tea'])->json('data.slug')];

        $person = fn (array $p) => $this->postJson('/api/people', $p + ['day_rate' => 15000, 'usage_fee' => 10000, 'tax_percent' => 5], $this->first)->assertCreated();
        $person(['name' => 'Achieng O.', 'part' => 'model', 'role' => 'Lead', 'email' => 'achieng@example.com', 'phone' => '0712 345 678', 'media' => ['photo']]);
        $person(['name' => 'Nia W.', 'part' => 'crew', 'role' => 'Photographer', 'phone' => '0722 000 111']);
        $person(['name' => 'Brian K.', 'part' => 'model', 'email' => 'brian@example.com']);
    }

    public function test_it_lists_people_from_your_other_jobs_without_their_fees(): void
    {
        $known = $this->getJson('/api/people/known', $this->second)->assertOk()->json('data');

        $this->assertSame(['Achieng O.', 'Brian K.', 'Nia W.'], array_column($known, 'name'));
        $this->assertSame(['key', 'name', 'part', 'role', 'email', 'phone', 'last_job'], array_keys($known[0]));
        $this->assertSame(['model', 'Lead', 'achieng@example.com', '0712 345 678', 'Coastal Linen'],
            [$known[0]['part'], $known[0]['role'], $known[0]['email'], $known[0]['phone'], $known[0]['last_job']]);
    }

    public function test_it_leaves_out_people_already_on_this_job_and_the_job_itself(): void
    {
        $this->postJson('/api/people', ['name' => 'Achieng Otieno', 'part' => 'model', 'email' => 'ACHIENG@example.com', 'day_rate' => 0, 'usage_fee' => 0], $this->second)->assertCreated();
        $this->assertSame(['Brian K.', 'Nia W.'], array_column($this->getJson('/api/people/known', $this->second)->json('data'), 'name'));

        // On the first job, the same email is already there (Achieng O.), so nobody new.
        $this->assertSame([], $this->getJson('/api/people/known', $this->first)->json('data'));
    }

    public function test_someone_on_two_jobs_shows_once_with_their_latest_details(): void
    {
        $third = ['X-Workspace' => $this->postJson('/api/jobs', ['name' => 'Rift Coffee'])->json('data.slug')];
        $this->postJson('/api/people', ['name' => 'Achieng Otieno', 'part' => 'creator', 'email' => 'achieng@example.com', 'day_rate' => 0, 'usage_fee' => 0], $this->second)->assertCreated();

        $known = collect($this->getJson('/api/people/known', $third)->json('data'));
        $this->assertSame(1, $known->where('email', 'achieng@example.com')->count());
        $achieng = $known->firstWhere('email', 'achieng@example.com');
        $this->assertSame(['Achieng Otieno', 'creator', 'Savannah Tea'], [$achieng['name'], $achieng['part'], $achieng['last_job']]);
    }

    public function test_people_whose_details_were_deleted_are_left_out(): void
    {
        JobPerson::withoutGlobalScopes()->where('email', 'brian@example.com')->update(['name' => PeopleEraser::REMOVED, 'email' => null, 'phone' => null]);
        $this->assertSame(['Achieng O.', 'Nia W.'], array_column($this->getJson('/api/people/known', $this->second)->json('data'), 'name'));
    }

    public function test_viewers_and_other_owners_see_no_one_from_jobs_they_dont_run(): void
    {
        $viewer = User::create(['name' => 'Viewer', 'email' => 'viewer@example.com', 'password' => 'secret-password']);
        $viewer->forceFill(['email_verified_at' => now()])->save();
        $job = Job::where('slug', $this->second['X-Workspace'])->first();
        $viewer->setRoleIn($job, 'viewer');
        $this->actingAs($viewer, 'sanctum')->getJson('/api/people/known', $this->second)->assertOk()->assertJsonPath('data', []);

        $other = User::create(['name' => 'Other', 'email' => 'other@example.com', 'password' => 'secret-password']);
        $other->forceFill(['email_verified_at' => now()])->save();
        Account::create(['name' => 'Other'])->members()->attach($other->id, ['role' => 'owner']);
        $slug = $this->actingAs($other, 'sanctum')->postJson('/api/jobs', ['name' => 'Their job'])->json('data.slug');
        $this->getJson('/api/people/known', ['X-Workspace' => $slug])->assertOk()->assertJsonPath('data', []);
    }
}
