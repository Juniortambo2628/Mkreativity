<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Job;
use App\Models\LicenceVersion;
use App\Models\Signature;
use App\Models\User;
use App\Notifications\SignedNotification;
use App\Notifications\SigningCodeNotification;
use App\Signing\Canonical;
use App\Signing\Device;
use App\Signing\Terms;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/** Signing a job's licence from its link, with a code, and the proof record it leaves. */
class SigningTest extends TestCase
{
    use RefreshDatabase;

    private const PHONE = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';

    private User $owner;

    private array $h;

    private string $token;

    protected function setUp(): void
    {
        parent::setUp();
        Notification::fake();
        $this->owner = $this->person('owner@example.com');
        $slug = $this->actingAs($this->owner, 'sanctum')->postJson('/api/jobs', ['name' => 'Coastal Linen'])->json('data.slug');
        $this->h = ['X-Workspace' => $slug];
        $this->token = $this->getJson('/api/job-link', $this->h)->json('data.token');
    }

    private function person(string $email): User
    {
        $user = User::create(['name' => ucfirst(strtok($email, '@')), 'email' => $email, 'password' => 'secret-password']);
        $user->forceFill(['email_verified_at' => now()])->save();
        Account::create(['name' => $user->name])->members()->attach($user->id, ['role' => 'owner']);

        return $user;
    }

    private function job(): Job
    {
        return Job::where('slug', $this->h['X-Workspace'])->first();
    }

    private function plan(): void
    {
        $this->actingAs($this->owner, 'sanctum');
        $this->putJson('/api/brief', ['purpose' => 'Example: adverts for the summer collection',
            'kind' => 'Photo shoot', 'shoot_on' => '2027-01-03', 'location' => 'Diani', 'brief' => 'The summer lookbook.',
            'platforms' => ['Instagram', 'TikTok'], 'countries' => ['Kenya'],
            'usage_starts_on' => '2027-01-01', 'usage_ends_on' => '2027-06-30', 'paid_promotion' => true, 'exclusive' => false,
        ], $this->h)->assertOk();
        $this->postJson('/api/people', ['name' => 'Coastal Linen', 'part' => 'brand', 'email' => 'brand@example.com', 'day_rate' => 0, 'usage_fee' => 0], $this->h)->assertCreated();
        $this->postJson('/api/people', ['name' => 'Achieng O.', 'part' => 'model', 'media' => ['photo', 'name'], 'email' => 'achieng@example.com', 'day_rate' => 15000, 'usage_fee' => 10000, 'tax_percent' => 5, 'pay_by' => '2027-01-10'], $this->h)->assertCreated();
        $this->postJson('/api/people', ['name' => 'Nia W.', 'part' => 'crew', 'role' => 'Photographer', 'email' => 'nia@example.com', 'day_rate' => 30000, 'usage_fee' => 7000], $this->h)->assertCreated();
    }

    /** Ask for a code for $email and return it, as the email would carry it. */
    private function code(string $email): string
    {
        $this->postJson("/api/link/{$this->token}/sign/code", ['email' => $email])->assertOk();
        $code = null;
        Notification::assertSentOnDemand(SigningCodeNotification::class, function ($n, $channels, AnonymousNotifiable $to) use ($email, &$code) {
            if (strcasecmp($to->routes['mail'], $email) === 0) {
                $code = $n->code;
            }

            return true;
        });
        $this->travel(61)->seconds(); // a new code can be asked for after a minute

        return $code;
    }

    private function opened(string $email): array
    {
        return $this->postJson("/api/link/{$this->token}/sign/open", ['email' => $email, 'code' => $this->code($email)])->assertOk()->json('data');
    }

    public function test_the_owner_freezes_the_plan_as_a_version_with_a_fingerprint(): void
    {
        $this->postJson('/api/licence', [], $this->h)->assertUnprocessable()
            ->assertJsonPath('message', 'Write the brief and the usage first, with the dates the work may run.');
        $this->plan();

        $made = $this->postJson('/api/licence', [], $this->h)->assertCreated()->assertJsonPath('data.number', 1);
        $version = LicenceVersion::withoutGlobalScopes()->first();
        $this->assertSame($made->json('data.sha256'), $version->sha256);
        $this->assertSame(Canonical::sha256(Terms::versionDocument('Coastal Linen', 1, $version->terms)), $version->sha256);
        $this->assertSame('placeholder', $version->terms['wording']['status']);
        $this->assertSame(30000, $version->terms['people'][2]['day_rate']);

        $this->postJson('/api/licence', [], $this->h)->assertUnprocessable()->assertJsonPath('message', 'Nothing has changed since version 1.');
        $this->getJson('/api/licence', $this->h)->assertOk()
            ->assertJsonPath('data.current.number', 1)
            ->assertJsonPath('data.current.out_of_date', false)
            ->assertJsonPath('data.current.placeholder_wording', true)
            ->assertJsonPath('data.people.1.name', 'Achieng O.')
            ->assertJsonPath('data.people.1.signature', null);
        $this->getJson("/api/link/{$this->token}")->assertOk()->assertJsonPath('data.signing.version', 1);

        // A change to the plan: the version is out of date until a new one is made.
        $this->putJson('/api/people/'.$version->terms['people'][1]['ref'], ['name' => 'Achieng O.', 'part' => 'model', 'media' => ['photo', 'name'], 'email' => 'achieng@example.com', 'day_rate' => 16000, 'usage_fee' => 10000], $this->h)->assertOk();
        $this->getJson('/api/licence', $this->h)->assertJsonPath('data.current.out_of_date', true);
        $this->postJson('/api/licence', [], $this->h)->assertCreated()->assertJsonPath('data.number', 2);

        $viewer = $this->person('viewer@example.com');
        $viewer->setRoleIn($this->job(), 'viewer');
        $this->actingAs($viewer, 'sanctum')->postJson('/api/licence', [], $this->h)->assertForbidden();
        $this->getJson('/api/licence', $this->h)->assertOk()->assertJsonPath('data.can_make', false);
    }

    public function test_someone_on_the_job_signs_with_a_code_and_leaves_a_proof_record(): void
    {
        $this->plan();
        $this->postJson('/api/licence', [], $this->h)->assertCreated();
        $this->app['auth']->forgetGuards();

        // An address that isn't on the job gets the same answer, and no email.
        $this->postJson("/api/link/{$this->token}/sign/code", ['email' => 'stranger@example.com'])->assertOk()
            ->assertJsonPath('message', 'If that address is on this job, a code is on its way. It can take a minute.');
        Notification::assertNothingSent();

        $code = $this->code('Achieng@Example.com');
        $this->assertMatchesRegularExpression('/^\d{6}$/', $code);
        $this->postJson("/api/link/{$this->token}/sign/open", ['email' => 'achieng@example.com', 'code' => '000000'.($code === '000000' ? '1' : '')])
            ->assertUnprocessable()->assertJsonPath('errors.code.0', 'That code isn’t right, or it has run out. Ask for a new one.');

        $open = $this->postJson("/api/link/{$this->token}/sign/open", ['email' => 'achieng@example.com', 'code' => $code])->assertOk();
        $doc = $open->json('data.document');
        $this->assertSame(['name' => 'Achieng O.', 'part' => 'model', 'role' => null, 'day_rate' => 15000, 'usage_fee' => 10000, 'tax_percent' => 5, 'pay_by' => '2027-01-10', 'media' => ['photo', 'name'], 'ai_copies' => false], $doc['you']);
        $this->assertSame([['name' => 'Coastal Linen', 'part' => 'brand', 'role' => null]], $doc['parties']);
        $this->assertArrayNotHasKey('everyone', $doc);
        $this->assertStringNotContainsString('Nia W.', $open->getContent());
        $this->assertStringNotContainsString('30000', $open->getContent());
        $this->assertSame(Canonical::sha256($doc), $open->json('data.document_sha256'));

        // The code works once.
        $this->postJson("/api/link/{$this->token}/sign/open", ['email' => 'achieng@example.com', 'code' => $code])->assertUnprocessable();

        $ticket = $open->json('data.ticket');
        $sha = $open->json('data.document_sha256');
        $this->postJson("/api/link/{$this->token}/sign", ['ticket' => $ticket, 'document_sha256' => $sha])
            ->assertUnprocessable()->assertJsonPath('errors.agree.0', 'Tick the box to say you agree.');
        $this->postJson("/api/link/{$this->token}/sign", ['ticket' => $ticket, 'document_sha256' => str_repeat('a', 64), 'agree' => true])->assertStatus(409);
        $this->postJson("/api/link/{$this->token}/sign", ['ticket' => 'forged', 'document_sha256' => $sha, 'agree' => true])->assertStatus(419);

        $this->withHeader('User-Agent', self::PHONE)->withServerVariables(['REMOTE_ADDR' => '198.51.100.7'])
            ->postJson("/api/link/{$this->token}/sign", ['ticket' => $ticket, 'document_sha256' => $sha, 'agree' => true])
            ->assertCreated()->assertJsonPath('data.document_sha256', $sha)->assertJsonPath('data.version', 1);
        $this->postJson("/api/link/{$this->token}/sign", ['ticket' => $ticket, 'document_sha256' => $sha, 'agree' => true])
            ->assertStatus(409)->assertJsonPath('message', 'You’ve already signed this version.');

        // The proof record: who, when, device, address, how, and exactly what.
        $signature = Signature::withoutGlobalScopes()->sole();
        $this->assertSame('198.51.100.7', $signature->ip);
        $this->assertSame('Chrome on Android', $signature->device);
        $this->assertSame('email-code', $signature->method);
        $this->assertSame('Code sent to a•••@example.com', $signature->method_detail);
        $this->assertSame($sha, hash('sha256', $signature->document));
        $this->assertTrue($signature->isIntact());

        // Their account was made quietly, with the address they proved.
        $account = User::where('email', 'achieng@example.com')->sole();
        $this->assertNotNull($account->email_verified_at);
        $this->assertSame($account->id, DB::table('job_people')->where('name', 'Achieng O.')->value('user_id'));
        $this->assertFalse(DB::table('job_user')->where('user_id', $account->id)->exists(), 'Signing does not add them to the job’s team.');
        Notification::assertSentTo($account, SignedNotification::class);
        $this->assertDatabaseHas('notifications', ['type' => 'LicenceSigned']);

        // The owner sees it, with the proof; a viewer sees who signed, not the proof.
        $this->actingAs($this->owner, 'sanctum');
        $this->getJson('/api/licence', $this->h)->assertJsonPath('data.people.1.signature.id', $signature->id)
            ->assertJsonPath('data.versions.0.signatures', 1);
        $this->getJson("/api/licence/signatures/{$signature->id}", $this->h)->assertOk()
            ->assertJsonPath('data.ip', '198.51.100.7')
            ->assertJsonPath('data.device', 'Chrome on Android')
            ->assertJsonPath('data.document_sha256', $sha)
            ->assertJsonPath('data.intact', true);
        $viewer = $this->person('viewer@example.com');
        $viewer->setRoleIn($this->job(), 'viewer');
        $this->actingAs($viewer, 'sanctum')->getJson("/api/licence/signatures/{$signature->id}", $this->h)->assertForbidden();

        // Another job can't reach it.
        $other = $this->actingAs($this->owner, 'sanctum')->postJson('/api/jobs', ['name' => 'Other'])->json('data.slug');
        $this->getJson("/api/licence/signatures/{$signature->id}", ['X-Workspace' => $other])->assertNotFound();

        // Signing again: the link says they already have.
        $this->app['auth']->forgetGuards();
        $again = $this->opened('achieng@example.com');
        $this->assertNull($again['ticket']);
        $this->assertNotNull($again['signed_at']);
    }

    public function test_the_brand_too_sees_only_its_own_part(): void
    {
        $this->plan();
        $this->postJson('/api/licence', [], $this->h)->assertCreated();
        $this->app['auth']->forgetGuards();

        $this->postJson("/api/link/{$this->token}/sign/code", ['email' => 'brand@example.com'])->assertOk();
        $code = null;
        Notification::assertSentOnDemand(SigningCodeNotification::class, function ($n) use (&$code) {
            $code = $n->code;

            return true;
        });
        $open = $this->postJson("/api/link/{$this->token}/sign/open", ['email' => 'brand@example.com', 'code' => $code])->assertOk();
        $this->assertArrayNotHasKey('everyone', $open->json('data.document'));
        $this->assertSame('brand', $open->json('data.document.you.part'));
        foreach (['Achieng O.', 'Nia W.', '15000', '30000'] as $private) {
            $this->assertStringNotContainsString($private, $open->getContent());
        }
    }

    public function test_a_new_version_while_someone_reads_asks_them_to_read_it_again(): void
    {
        $this->plan();
        $this->postJson('/api/licence', [], $this->h)->assertCreated();
        $this->app['auth']->forgetGuards();
        $open = $this->opened('achieng@example.com');

        $this->actingAs($this->owner, 'sanctum')->putJson('/api/brief', ['purpose' => 'Example: adverts for the summer collection', 'usage_starts_on' => '2027-01-01', 'usage_ends_on' => '2027-12-31'], $this->h)->assertOk();
        $this->postJson('/api/licence', [], $this->h)->assertCreated();
        $this->app['auth']->forgetGuards();

        $this->postJson("/api/link/{$this->token}/sign", ['ticket' => $open['ticket'], 'document_sha256' => $open['document_sha256'], 'agree' => true])
            ->assertStatus(409)->assertJsonPath('message', 'The licence changed while you were reading. Open your link again to read the new version.');
        $this->assertSame(0, Signature::withoutGlobalScopes()->count());
    }

    public function test_wrong_codes_are_limited_and_links_without_a_version_say_so(): void
    {
        $this->plan();
        $this->app['auth']->forgetGuards();
        $this->postJson("/api/link/{$this->token}/sign/code", ['email' => 'achieng@example.com'])->assertUnprocessable()
            ->assertJsonPath('message', 'There’s nothing to sign on this job yet. The job’s owner will tell you when there is.');
        $this->postJson('/api/link/'.str_repeat('x', 40).'/sign/code', ['email' => 'achieng@example.com'])->assertNotFound();

        $this->actingAs($this->owner, 'sanctum')->postJson('/api/licence', [], $this->h)->assertCreated();
        $this->app['auth']->forgetGuards();
        $this->code('achieng@example.com');
        for ($i = 0; $i < 6; $i++) {
            $this->postJson("/api/link/{$this->token}/sign/open", ['email' => 'achieng@example.com', 'code' => '12345'.$i])->assertUnprocessable();
        }
        $this->postJson("/api/link/{$this->token}/sign/open", ['email' => 'achieng@example.com', 'code' => '999999'])
            ->assertUnprocessable()->assertJsonPath('errors.code.0', fn ($m) => str_starts_with($m, 'Too many tries.'));
    }

    public function test_devices_and_fingerprints_read_the_same_every_time(): void
    {
        $this->assertSame('Chrome on Android', Device::describe(self::PHONE));
        $this->assertSame('Safari on iPhone', Device::describe('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'));
        $this->assertSame('Edge on Windows', Device::describe('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0'));
        $this->assertSame('Unknown device', Device::describe(null));

        $this->assertSame(Canonical::sha256(['b' => 1, 'a' => ['y' => 'é', 'x' => [2, 1]]]), Canonical::sha256(['a' => ['x' => [2, 1], 'y' => 'é'], 'b' => 1]));
        $this->assertSame('{"a":{"x":[2,1],"y":"é/"},"b":1}', Canonical::json(['b' => 1, 'a' => ['y' => 'é/', 'x' => [2, 1]]]));
    }
}
