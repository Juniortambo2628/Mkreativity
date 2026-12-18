<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Job;
use App\Models\User;
use App\Notifications\SigningCodeNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/** Your work: every job you're on, and one job in full, as the team or as someone in it. */
class WorkTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private array $h;

    private array $ids = [];

    private string $token;

    protected function setUp(): void
    {
        parent::setUp();
        Notification::fake();
        $this->travelTo(Carbon::parse('2027-01-02 09:00', 'Africa/Nairobi'));
        $this->owner = $this->person('owner@example.com', 'Wanjiru Owner');
        $slug = $this->actingAs($this->owner, 'sanctum')->postJson('/api/jobs', ['name' => 'Coastal Linen'])->json('data.slug');
        $this->h = ['X-Workspace' => $slug];
        $this->putJson('/api/brief', ['purpose' => 'Example: adverts for the summer collection', 
            'kind' => 'Photo shoot', 'shoot_on' => '2027-01-03', 'location' => 'Diani', 'brief' => 'The summer lookbook.',
            'platforms' => ['Instagram'], 'countries' => ['Kenya'], 'usage_starts_on' => '2027-01-01', 'usage_ends_on' => '2027-01-31', 'renewal_percent' => 110,
        ], $this->h)->assertOk();
        foreach ([
            ['name' => 'Coastal Linen', 'part' => 'brand', 'day_rate' => 0, 'usage_fee' => 0],
            ['name' => 'Achieng O.', 'part' => 'model', 'media' => ['photo', 'name'], 'email' => 'achieng@example.com', 'day_rate' => 15000, 'usage_fee' => 10000, 'tax_percent' => 5, 'pay_by' => '2027-01-10'],
            ['name' => 'Nia W.', 'part' => 'crew', 'role' => 'Photographer', 'email' => 'nia@example.com', 'day_rate' => 30000, 'usage_fee' => 10000, 'tax_percent' => 5, 'pay_by' => '2027-01-04'],
        ] as $p) {
            $this->ids[$p['name']] = $this->postJson('/api/people', $p, $this->h)->assertCreated()->json('data.id');
        }
        $this->postJson('/api/call-sheet', ['starts_at' => '2027-01-03T07:30', 'ends_at' => '2027-01-03T08:30', 'title' => 'Hair and make-up', 'location' => 'Villa 2'], $this->h)->assertCreated();
        $this->postJson('/api/licence', [], $this->h)->assertCreated();
        $this->token = $this->getJson('/api/job-link', $this->h)->json('data.token');
    }

    private function person(string $email, string $name): User
    {
        $user = User::create(['name' => $name, 'email' => $email, 'password' => 'secret-password']);
        $user->forceFill(['email_verified_at' => now()])->save();
        Account::create(['name' => $user->name])->members()->attach($user->id, ['role' => 'owner']);

        return $user;
    }

    private function job(): Job
    {
        return Job::where('slug', $this->h['X-Workspace'])->first();
    }

    /** $email signs the current version from the job's link, as they would; their account comes with it. */
    private function signs(string $email): User
    {
        $this->app['auth']->forgetGuards();
        $this->postJson("/api/link/{$this->token}/sign/code", ['email' => $email])->assertOk();
        $code = null;
        Notification::assertSentOnDemand(SigningCodeNotification::class, function ($n, $c, AnonymousNotifiable $to) use ($email, &$code) {
            $code = $to->routes['mail'] === $email ? $n->code : $code;

            return true;
        });
        $open = $this->postJson("/api/link/{$this->token}/sign/open", ['email' => $email, 'code' => $code])->assertOk();
        $this->postJson("/api/link/{$this->token}/sign", ['ticket' => $open->json('data.ticket'), 'document_sha256' => $open->json('data.document_sha256'), 'agree' => true])->assertCreated();
        $this->app['auth']->forgetGuards();
        $this->travel(61)->seconds();

        return User::where('email', $email)->firstOrFail();
    }

    public function test_the_team_sees_its_jobs_and_who_has_signed(): void
    {
        $this->signs('achieng@example.com');
        $list = $this->actingAs($this->owner, 'sanctum')->getJson('/api/work')->assertOk()
            ->assertJsonPath('data.first_name', 'Wanjiru')->assertJsonPath('data.can_start', true)
            ->assertJsonPath('data.stats.active', 1)->assertJsonPath('data.stats.renewals_due', 1)
            ->assertJsonPath('data.stats.to_sign', 0)->assertJsonPath('data.stats.earned_this_year', null);
        $card = $list->json('data.jobs.0');
        $this->assertSame(['Coastal Linen', 'owner', 1, 3, 1, 29, null], [$card['name'], $card['role'], $card['signed']['count'], $card['signed']['of'], $card['shoot_in'], $card['days_left'], $card['you']]);

        $job = $this->getJson('/api/work/'.$this->job()->slug)->assertOk()
            ->assertJsonPath('data.team.sees_fees', true)->assertJsonPath('data.link', $this->token)
            ->assertJsonPath('data.renewal.remind_on', '2027-01-01')->assertJsonPath('data.call_sheet.0.title', 'Hair and make-up');
        $people = collect($job->json('data.team.people'))->keyBy('name');
        $this->assertNotNull($people['Achieng O.']['signed_at']);
        $this->assertSame([38000, 'due'], [$people['Nia W.']['net_fee'], $people['Nia W.']['payment']]);

        // A viewer sees who has signed and how payments stand, not the amounts, and not the link.
        $viewer = $this->person('viewer@example.com', 'Vera Viewer');
        $viewer->setRoleIn($this->job(), 'viewer');
        $seen = $this->actingAs($viewer, 'sanctum')->getJson('/api/work/'.$this->job()->slug)->assertOk()
            ->assertJsonPath('data.team.sees_fees', false)->assertJsonPath('data.link', null);
        $this->assertSame('due', collect($seen->json('data.team.people'))->firstWhere('name', 'Nia W.')['payment']);
        foreach (['net_fee', '38000', '23750', '"paid"'] as $private) {
            $this->assertStringNotContainsString($private, $seen->getContent());
        }
    }

    public function test_someone_who_signed_sees_their_own_part_and_fee_only(): void
    {
        $achieng = $this->signs('achieng@example.com');
        $this->actingAs($this->owner, 'sanctum')->postJson('/api/payments', ['job_person_id' => $this->ids['Achieng O.'], 'amount' => 10000, 'paid_on' => '2027-01-02', 'method' => 'mpesa'], $this->h)->assertCreated();
        $this->app['auth']->forgetGuards();

        $list = $this->actingAs($achieng, 'sanctum')->getJson('/api/work')->assertOk()
            ->assertJsonPath('data.can_start', false)->assertJsonPath('data.stats.earned_this_year', 10000)
            ->assertJsonPath('data.jobs.0.role', null)->assertJsonPath('data.jobs.0.you.part', 'model')
            ->assertJsonPath('data.jobs.0.you.to_sign', false)->assertJsonPath('data.jobs.0.signed', null);

        $job = $this->getJson('/api/work/'.$this->job()->slug)->assertOk()
            ->assertJsonPath('data.you.net_fee', 23750)->assertJsonPath('data.you.paid', 10000)
            ->assertJsonPath('data.you.payment', 'part-paid')->assertJsonPath('data.you.renewal_fee', 27500)
            ->assertJsonPath('data.you.media', ['photo', 'name'])->assertJsonPath('data.you.ai_copies', false)->assertJsonPath('data.work.purpose', 'Example: adverts for the summer collection')
            ->assertJsonPath('data.link', $this->token)->assertJsonMissingPath('data.team');
        foreach (['Nia W.', '30000', '38000', 'nia@example.com', 'Wanjiru'] as $private) {
            $this->assertStringNotContainsString($private, $job->getContent().$list->getContent());
        }

        // A new version: it's waiting for their signature again.
        $this->app['auth']->forgetGuards();
        $this->actingAs($this->owner, 'sanctum')->putJson('/api/people/'.$this->ids['Achieng O.'], ['name' => 'Achieng O.', 'part' => 'model', 'media' => ['photo', 'name'], 'email' => 'achieng@example.com', 'day_rate' => 16000, 'usage_fee' => 10000, 'tax_percent' => 5], $this->h)->assertOk();
        $this->postJson('/api/licence', [], $this->h)->assertCreated();
        $this->app['auth']->forgetGuards();
        $this->actingAs($achieng, 'sanctum')->getJson('/api/work')->assertJsonPath('data.stats.to_sign', 1)->assertJsonPath('data.jobs.0.you.to_sign', true);
    }

    public function test_jobs_you_are_not_on_and_suspended_jobs_stay_out(): void
    {
        $stranger = $this->person('stranger@example.com', 'Sam Stranger');
        $this->actingAs($stranger, 'sanctum')->getJson('/api/work')->assertOk()->assertJsonCount(0, 'data.jobs');
        $this->getJson('/api/work/'.$this->job()->slug)->assertNotFound();

        $this->job()->forceFill(['status' => 'suspended'])->save();
        $this->app['auth']->forgetGuards();
        $this->actingAs($this->owner, 'sanctum')->getJson('/api/work')->assertJsonCount(0, 'data.jobs');
        $this->getJson('/api/work/'.$this->job()->slug)->assertNotFound();
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/work')->assertUnauthorized();
    }
}
