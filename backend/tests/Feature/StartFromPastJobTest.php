<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Job;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Starting a job from a past one (POST /jobs with `from`). */
class StartFromPastJobTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private array $old;

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner = $this->user('owner@example.com');
        $this->old = ['X-Workspace' => $this->actingAs($this->owner, 'sanctum')->postJson('/api/jobs', ['name' => 'Coastal Linen summer'])->json('data.slug')];
        $this->putJson('/api/brief', ['purpose' => 'Example: adverts', 'kind' => 'Photo shoot', 'shoot_on' => '2027-01-03', 'location' => 'Diani', 'brief' => 'The summer lookbook.',
            'platforms' => ['Instagram'], 'countries' => ['Kenya'], 'usage_starts_on' => '2027-01-01', 'usage_ends_on' => '2027-06-30', 'renewal_percent' => 40, 'paid_promotion' => true], $this->old)->assertOk();
        $this->postJson('/api/people', ['name' => 'Achieng O.', 'part' => 'model', 'role' => 'Lead', 'email' => 'achieng@example.com', 'phone' => '0712 345 902', 'media' => ['photo'], 'day_rate' => 15000, 'usage_fee' => 10000, 'tax_percent' => 10, 'pay_by' => '2027-01-10'], $this->old)->assertCreated();
        $this->postJson('/api/call-sheet', ['starts_at' => '2027-01-03T07:30', 'ends_at' => '2027-01-03T08:30', 'title' => 'Hair and make-up', 'location' => 'Villa 2'], $this->old)->assertCreated();
        $this->postJson('/api/licence', [], $this->old)->assertCreated();
    }

    private function user(string $email): User
    {
        $u = User::create(['name' => ucfirst(strtok($email, '@')), 'email' => $email, 'password' => 'secret-password']);
        $u->forceFill(['email_verified_at' => now()])->save();
        Account::create(['name' => $u->name])->members()->attach($u->id, ['role' => 'owner']);

        return $u;
    }

    public function test_it_copies_the_plan_without_dates_fees_or_signing(): void
    {
        $slug = $this->postJson('/api/jobs', ['name' => 'Coastal Linen winter', 'from' => $this->old['X-Workspace'], 'shoot_on' => '2027-07-05'])->assertCreated()->json('data.slug');
        $h = ['X-Workspace' => $slug];

        $brief = $this->getJson('/api/brief', $h)->assertOk()->json('data');
        $this->assertSame(['Photo shoot', 'Diani', 'Example: adverts', ['Instagram'], 40, '2027-07-05', null, null],
            [$brief['kind'], $brief['location'], $brief['purpose'], $brief['platforms'], $brief['renewal_percent'], $brief['shoot_on'], $brief['usage_starts_on'], $brief['usage_ends_on']]);

        $person = $this->getJson('/api/people', $h)->json('data.0');
        $this->assertSame(['Achieng O.', 'model', 'Lead', 'achieng@example.com', '0712 345 902', ['photo'], 0, 0, 5, null],
            [$person['name'], $person['part'], $person['role'], $person['email'], $person['phone'], $person['media'], $person['day_rate'], $person['usage_fee'], $person['tax_percent'], $person['pay_by']]);

        $item = $this->getJson('/api/call-sheet', $h)->json('data.0');
        $this->assertSame(['2027-07-05T07:30', '2027-07-05T08:30', 'Hair and make-up'], [$item['starts_at'], $item['ends_at'], $item['title']]);

        $this->assertNull($this->getJson('/api/licence', $h)->json('data.current'));
        $this->assertSame(2, Job::count());
    }

    public function test_without_a_new_shoot_day_the_call_sheet_stays_behind(): void
    {
        $slug = $this->postJson('/api/jobs', ['name' => 'Again', 'from' => $this->old['X-Workspace']])->assertCreated()->json('data.slug');
        $this->assertSame([], $this->getJson('/api/call-sheet', ['X-Workspace' => $slug])->json('data'));
        $this->assertCount(1, $this->getJson('/api/people', ['X-Workspace' => $slug])->json('data'));
    }

    public function test_only_from_a_job_you_own_or_edit(): void
    {
        $other = $this->user('other@example.com');
        $this->actingAs($other, 'sanctum')->postJson('/api/jobs', ['name' => 'Copy', 'from' => $this->old['X-Workspace']])
            ->assertStatus(422)->assertJsonPath('errors.from.0', 'Choose one of the jobs you own or edit.');
        $other->setRoleIn(Job::where('slug', $this->old['X-Workspace'])->first(), 'viewer');
        $this->postJson('/api/jobs', ['name' => 'Copy', 'from' => $this->old['X-Workspace']])->assertStatus(422);
        $this->assertSame(1, Job::count());
    }
}
