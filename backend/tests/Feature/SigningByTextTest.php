<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Signature;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Okjt\Kit\Messaging\MessageLog;
use Okjt\Kit\Messaging\Sms\FakeSmsGateway;
use Okjt\Kit\Messaging\Sms\SmsGateway;
use Okjt\Kit\Switches\Switches;
use Tests\TestCase;

/** Signing codes by text: offered only once texts are on and set up, to the phone the job has. */
class SigningByTextTest extends TestCase
{
    use RefreshDatabase;

    private FakeSmsGateway $sms;

    private string $token;

    protected function setUp(): void
    {
        parent::setUp();
        Notification::fake();
        $this->app->instance(SmsGateway::class, $this->sms = new FakeSmsGateway);
        $owner = User::create(['name' => 'Owner', 'email' => 'owner@example.com', 'password' => 'secret-password']);
        $owner->forceFill(['email_verified_at' => now()])->save();
        Account::create(['name' => 'Owner'])->members()->attach($owner->id, ['role' => 'owner']);
        $h = ['X-Workspace' => $this->actingAs($owner, 'sanctum')->postJson('/api/jobs', ['name' => 'Coastal Linen'])->json('data.slug')];
        $this->token = $this->getJson('/api/job-link', $h)->json('data.token');
        $this->putJson('/api/brief', ['purpose' => 'Example: adverts', 'kind' => 'Photo shoot', 'shoot_on' => '2027-01-03',
            'platforms' => ['Instagram'], 'countries' => ['Kenya'], 'usage_starts_on' => '2027-01-01', 'usage_ends_on' => '2027-06-30'], $h)->assertOk();
        $this->postJson('/api/people', ['name' => 'Achieng O.', 'part' => 'model', 'media' => ['photo'], 'email' => 'achieng@example.com', 'phone' => '0712 345 902', 'day_rate' => 15000, 'usage_fee' => 10000], $h)->assertCreated();
        $this->postJson('/api/people', ['name' => 'Nia W.', 'part' => 'crew', 'email' => 'nia@example.com', 'day_rate' => 30000, 'usage_fee' => 7000], $h)->assertCreated();
        $this->postJson('/api/licence', [], $h)->assertCreated();
        $this->app['auth']->forgetGuards();
    }

    private function textsOn(): void
    {
        Switches::set('sms', true);
    }

    public function test_texts_are_off_until_switched_on_and_set_up(): void
    {
        $this->getJson("/api/link/{$this->token}")->assertJsonPath('data.signing.texts', false);
        $this->postJson("/api/link/{$this->token}/sign/code", ['email' => 'achieng@example.com', 'by' => 'sms'])->assertOk();
        $this->assertSame([], $this->sms->sent);
        $this->assertSame(0, DB::table('signing_codes')->count());

        $this->textsOn();
        $this->sms->configured = false;
        $this->getJson("/api/link/{$this->token}")->assertJsonPath('data.signing.texts', false);
        $this->sms->configured = true;
        $this->getJson("/api/link/{$this->token}")->assertJsonPath('data.signing.texts', true);
    }

    public function test_a_texted_code_signs_and_the_proof_says_it_was_texted(): void
    {
        $this->textsOn();
        $this->postJson("/api/link/{$this->token}/sign/code", ['email' => 'achieng@example.com', 'by' => 'sms'])->assertOk()
            ->assertJsonPath('message', 'If that address is on this job with a phone number, a text is on its way. It can take a minute.');
        $this->assertCount(1, $this->sms->sent);
        $this->assertSame('254712345902', $this->sms->sent[0]['phone']);
        preg_match('/: (\d{6})\./', $this->sms->sent[0]['message'], $m);
        Notification::assertNothingSent();

        // The kit's message log keeps the text, never the code.
        $logged = MessageLog::sole();
        $this->assertSame('sent', $logged->status);
        $this->assertStringNotContainsString($m[1], $logged->body);
        $this->assertStringContainsString('••••••', $logged->body);

        $opened = $this->postJson("/api/link/{$this->token}/sign/open", ['email' => 'achieng@example.com', 'code' => $m[1]])->assertOk()->json('data');
        $this->postJson("/api/link/{$this->token}/sign", ['ticket' => $opened['ticket'], 'document_sha256' => $opened['document_sha256'], 'agree' => true])->assertCreated();

        $signature = Signature::withoutGlobalScopes()->sole();
        $this->assertSame(['sms-code', 'Code texted to 07** *** 902'], [$signature->method, $signature->method_detail]);
    }

    public function test_no_phone_or_a_refused_text_sends_nothing_and_says_the_same(): void
    {
        $this->textsOn();
        $this->postJson("/api/link/{$this->token}/sign/code", ['email' => 'nia@example.com', 'by' => 'sms'])->assertOk()
            ->assertJsonPath('message', 'If that address is on this job with a phone number, a text is on its way. It can take a minute.');
        $this->assertSame([], $this->sms->sent);

        $this->sms->refuse = 'Example: insufficient balance';
        $this->postJson("/api/link/{$this->token}/sign/code", ['email' => 'achieng@example.com', 'by' => 'sms'])->assertOk();
        $failed = MessageLog::sole();
        $this->assertSame('failed', $failed->status);
        $this->assertStringContainsString('••••••', $failed->body);

        // Email still works as before.
        $this->travel(61)->seconds();
        $this->postJson("/api/link/{$this->token}/sign/code", ['email' => 'achieng@example.com'])->assertOk();
        $this->assertSame('email', DB::table('signing_codes')->latest('id')->value('sent_by'));
    }
}
