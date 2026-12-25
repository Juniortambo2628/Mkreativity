<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Job;
use App\Models\JobPerson;
use App\Models\User;
use App\Privacy\PeopleEraser;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** The dashboard's search (GET /search): the open job's records, and only what its team may see. */
class SearchTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private Job $job;

    private Job $other;

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner = $this->user('owner@example.com');
        Account::create(['name' => 'Owner'])->members()->attach($this->owner->id, ['role' => 'owner']);
        $this->actingAs($this->owner, 'sanctum');
        $this->job = Job::findByKey($this->postJson('/api/jobs', ['name' => 'Coastal Linen'])->json('data.slug'));
        $this->other = Job::findByKey($this->postJson('/api/jobs', ['name' => 'Beach Towels'])->json('data.slug'));

        $fees = ['day_rate' => 48123, 'usage_fee' => 10000, 'tax_percent' => 5];
        $this->add('/api/people', ['name' => 'Achieng Example', 'part' => 'model', 'role' => 'Lead', 'email' => 'achieng@example.com', 'phone' => '0712 345 678', 'media' => ['photo']] + $fees);
        $this->add('/api/call-sheet', ['starts_at' => '2027-01-14T07:30', 'title' => 'Hair and make-up', 'location' => 'The beach house']);
        $this->add('/api/extras', ['kind' => 'place', 'name' => 'A private beach house', 'status' => 'ask']);
        $this->add('/api/shortlists', ['kind' => 'location', 'name' => 'Diani beach']);
        $this->add('/api/mood', ['caption' => 'Beach at dawn', 'link' => 'https://example.com/dawn']);
        $this->add('/api/notes', ['title' => 'Parking', 'body' => 'By the beach gate']);
        $this->add('/api/people', ['name' => 'Beach Crew', 'part' => 'crew'] + $fees, $this->other);
    }

    private function user(string $email): User
    {
        $user = User::create(['name' => 'Someone', 'email' => $email, 'password' => 'secret-password']);
        $user->forceFill(['email_verified_at' => now()])->save();

        return $user;
    }

    private function add(string $path, array $data, ?Job $job = null): void
    {
        $this->postJson($path, $data, $this->on($job))->assertCreated();
    }

    private function on(?Job $job = null): array
    {
        return ['X-Workspace' => ($job ?? $this->job)->slug];
    }

    private function found(string $q, ?Job $job = null): array
    {
        return $this->getJson('/api/search?q='.urlencode($q), $this->on($job))->assertOk()->json('data');
    }

    /** ["extra: A private beach house", …] */
    private function titles(string $q, ?Job $job = null): array
    {
        return array_map(fn ($r) => "{$r['type']}: {$r['title']}", $this->found($q, $job));
    }

    public function test_it_finds_every_kind_of_record_on_the_open_job_and_none_of_another_jobs(): void
    {
        $this->assertSame([
            'call: Hair and make-up', 'extra: A private beach house', 'option: Diani beach', 'mood: Beach at dawn', 'note: Parking', 'job: Beach Towels',
        ], $this->titles('beach'));
        $this->assertSame(['person: Beach Crew'], $this->titles('beach', $this->other));
    }

    public function test_every_word_must_match_in_any_order(): void
    {
        $this->assertSame(['extra: A private beach house'], $this->titles('house private'));
        $this->assertSame([], $this->titles('house towels'));
        $this->assertSame([], $this->titles('b'));
        $this->assertSame([], $this->titles(''));
    }

    public function test_it_never_finds_or_gives_fees_or_contacts(): void
    {
        $person = $this->found('achieng@example.com');
        $this->assertSame([['type' => 'person', 'id' => $person[0]['id'], 'title' => 'Achieng Example', 'part' => 'model', 'text' => 'Lead']], $person);
        $this->assertSame([], $this->titles('48123'));
        $this->assertSame([], $this->titles('0712'));
    }

    public function test_a_viewer_finds_records_and_only_the_jobs_they_are_on(): void
    {
        $viewer = $this->user('viewer@example.com');
        $viewer->setRoleIn($this->job, 'viewer');
        $this->actingAs($viewer, 'sanctum');

        $this->assertSame(['person: Achieng Example'], $this->titles('achieng'));
        $this->assertNotContains('job: Beach Towels', $this->titles('beach'));
    }

    public function test_a_suspended_job_stays_out(): void
    {
        $this->other->update(['status' => 'suspended']);
        $this->assertNotContains('job: Beach Towels', $this->titles('beach'));
    }

    public function test_someone_not_on_the_job_gets_nothing(): void
    {
        $this->actingAs($this->user('stranger@example.com'), 'sanctum');
        $this->getJson('/api/search?q=beach', $this->on())->assertForbidden();
    }

    public function test_someone_whose_details_were_deleted_is_not_found(): void
    {
        JobPerson::withoutGlobalScopes()->where('name', 'Achieng Example')->update(['name' => PeopleEraser::REMOVED]);
        $this->assertSame([], $this->titles(PeopleEraser::REMOVED));
        $this->assertSame([], $this->titles('Lead'));
    }
}
