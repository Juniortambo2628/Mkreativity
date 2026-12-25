<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Okjt\Kit\Messaging\MessageLog;
use Okjt\Kit\Messaging\WhatsApp\CloudApiGateway;
use Okjt\Kit\Messaging\WhatsApp\FakeWhatsAppGateway;
use Okjt\Kit\Messaging\WhatsApp\LogGateway;
use Okjt\Kit\Messaging\WhatsApp\WhatsAppGateway;
use Okjt\Kit\Privacy\ErasureRequest;
use Okjt\Kit\Switches\Switches;
use Tests\TestCase;

/** Reminders on WhatsApp: as well as email, only to those who asked, on their own number, with no fees. */
class WhatsAppRemindersTest extends TestCase
{
    use RefreshDatabase;

    private FakeWhatsAppGateway $meta;

    private User $owner;

    private User $achieng;

    private array $h;

    protected function setUp(): void
    {
        parent::setUp();
        Notification::fake();
        Http::preventStrayRequests();
        $this->travelTo(Carbon::parse('2027-01-07 07:00', 'Africa/Nairobi'));
        $this->app->instance(WhatsAppGateway::class, $this->meta = new FakeWhatsAppGateway);
        Switches::set('whatsapp', true);
        $this->owner = $this->user('Owner', 'owner@example.com');
        Account::create(['name' => 'Owner'])->members()->attach($this->owner->id, ['role' => 'owner']);
        // An account from an earlier job: on this one they're known by their email until they sign.
        $this->achieng = $this->user('Achieng O.', 'achieng@example.com');
        $this->h = ['X-Workspace' => $this->actingAs($this->owner, 'sanctum')->postJson('/api/jobs', ['name' => 'Coastal Linen'])->json('data.slug')];
        $this->putJson('/api/brief', ['purpose' => 'Example: adverts', 'kind' => 'Photo shoot', 'shoot_on' => '2027-01-03',
            'platforms' => ['Instagram'], 'countries' => ['Kenya'], 'usage_starts_on' => '2027-01-01', 'usage_ends_on' => '2027-01-31', 'renewal_percent' => 110], $this->h)->assertOk();
        $this->postJson('/api/people', ['name' => 'Coastal Linen', 'part' => 'brand', 'email' => 'brand@example.com', 'phone' => '0700 111 222', 'day_rate' => 0, 'usage_fee' => 0], $this->h)->assertCreated();
        $this->postJson('/api/people', ['name' => 'Achieng O.', 'part' => 'model', 'media' => ['photo'], 'email' => 'Achieng@example.com', 'phone' => '0712 345 902', 'day_rate' => 15000, 'usage_fee' => 10000, 'tax_percent' => 5, 'pay_by' => '2027-01-10'], $this->h)->assertCreated();
    }

    private function user(string $name, string $email): User
    {
        $user = User::create(['name' => $name, 'email' => $email, 'password' => 'secret-password']);
        $user->forceFill(['email_verified_at' => now()])->save();

        return $user;
    }

    private function ask(User $user, string $number): void
    {
        $this->actingAs($user, 'sanctum')->putJson('/api/work/whatsapp', ['number' => $number, 'agree' => true])->assertOk();
    }

    /** @return array<string, list<array>> what went, by number */
    private function sent(): array
    {
        return collect($this->meta->sent)->groupBy(fn ($m) => ltrim($m['to'], '+'))->map(fn ($g) => $g->map(fn ($m) => [$m['template'], $m['params']])->all())->all();
    }

    public function test_you_give_your_own_number_and_your_yes_and_can_turn_it_off(): void
    {
        $this->actingAs($this->achieng, 'sanctum');
        $this->getJson('/api/work')->assertJsonPath('data.whatsapp', ['ready' => true, 'number' => null]);
        $this->putJson('/api/work/whatsapp', ['number' => '12345', 'agree' => true])->assertStatus(422)->assertJsonValidationErrors('number');
        $this->putJson('/api/work/whatsapp', ['number' => '0722 000 111'])->assertStatus(422)->assertJsonValidationErrors('agree');
        $this->putJson('/api/work/whatsapp', ['number' => '0722 000 111', 'agree' => true])->assertOk()->assertJsonPath('data.number', '0722 000 111');

        $row = DB::table('users')->where('id', $this->achieng->id)->first();
        $this->assertStringNotContainsString('722000111', $row->whatsapp_number);
        $this->assertNotNull($row->whatsapp_agreed_at);
        $this->getJson('/api/work')->assertJsonPath('data.whatsapp.number', '0722 000 111');
        // Nobody else is given it, and it isn't on the account's own record either.
        $this->assertStringNotContainsString('whatsapp', $this->getJson('/api/user')->getContent());
        $this->assertStringNotContainsString('722', $this->actingAs($this->owner, 'sanctum')->getJson('/api/people', $this->h)->getContent());

        // Off, even while WhatsApp itself is switched off.
        Switches::set('whatsapp', false);
        $this->actingAs($this->achieng, 'sanctum')->putJson('/api/work/whatsapp', ['number' => '0733 000 111', 'agree' => true])->assertStatus(422);
        $this->putJson('/api/work/whatsapp', ['number' => null])->assertOk()->assertJsonPath('data.number', null);
        $row = DB::table('users')->where('id', $this->achieng->id)->first();
        $this->assertNull($row->whatsapp_number);
        $this->assertNull($row->whatsapp_agreed_at);
    }

    public function test_pay_reminders_go_to_those_who_asked_with_no_amounts(): void
    {
        // Nobody has asked: the phone the owner typed is never used.
        $this->artisan('payments:remind')->assertSuccessful();
        $this->assertSame([], $this->meta->sent);

        DB::table('payment_reminders')->delete();
        $this->ask($this->achieng, '0722 000 111');
        $this->ask($this->owner, '0733 000 222');
        $this->artisan('payments:remind')->assertSuccessful();
        $this->assertEquals([
            '254722000111' => [['mkr_pay_soon', ['Coastal Linen', '10 January 2027']]],
            '254733000222' => [['mkr_team_pay', ['Coastal Linen', '1 payment']]],
        ], $this->sent());

        // Once, then once more when it's late.
        $this->artisan('payments:remind');
        $this->assertCount(2, $this->meta->sent);
        $this->travel(4)->days();
        $this->artisan('payments:remind');
        $this->assertSame(['mkr_pay_late', ['Coastal Linen', '10 January 2027']], $this->sent()['254722000111'][1]);

        $logged = MessageLog::where('channel', 'whatsapp')->orderBy('id')->pluck('body');
        $this->assertSame('Your pay for Coastal Linen is due to reach you by 10 January 2027. The brand pays you directly.', $logged[0]);
        $this->assertStringNotContainsString('23,750', $logged->implode(' '));
        $this->assertStringNotContainsString('Achieng', $logged->implode(' '));
    }

    public function test_sign_and_renewal_reminders(): void
    {
        $this->ask($this->achieng, '0722 000 111');
        $this->ask($this->owner, '0733 000 222');
        $this->postJson('/api/licence', [], $this->h)->assertCreated();
        $this->postJson('/api/licence/remind', [], $this->h)->assertOk()->assertJsonPath('data.sent', 2);
        $this->assertEquals(['254722000111' => [['mkr_sign', ['Coastal Linen', '1']]]], $this->sent());
        // Once a day, as the email.
        $this->postJson('/api/licence/remind', [], $this->h)->assertOk();
        $this->assertCount(1, $this->meta->sent);

        $this->artisan('licences:remind-renewals')->assertSuccessful();
        $this->assertSame(['mkr_renewal', ['Coastal Linen', '31 January 2027']], $this->sent()['254722000111'][1]);
        $this->assertSame([['mkr_team_renewal', ['Coastal Linen', '31 January 2027']]], $this->sent()['254733000222']);
    }

    public function test_nothing_goes_while_off_or_to_an_email_nobody_has_proved(): void
    {
        $this->ask($this->achieng, '0722 000 111');
        Switches::set('whatsapp', false);
        $this->artisan('payments:remind');
        Switches::set('whatsapp', true);
        DB::table('payment_reminders')->delete();
        $this->achieng->forceFill(['email_verified_at' => null])->save();
        $this->artisan('payments:remind');
        $this->assertSame([], $this->meta->sent);
        $this->assertSame(0, MessageLog::count());
    }

    public function test_a_refusal_from_meta_never_stops_the_emails(): void
    {
        config(['queue.default' => 'database']);
        $this->ask($this->achieng, '0722 000 111');
        $this->meta->refuse = 'Example: template paused';
        $this->artisan('payments:remind')->assertSuccessful();
        Notification::assertSentOnDemandTimes(\App\Notifications\PaymentReminderNotification::class, 2);
        $this->assertSame(1, DB::table('queue_jobs')->count());
    }

    public function test_deleting_someone_takes_their_number_and_the_messages(): void
    {
        $this->ask($this->achieng, '0722 000 111');
        $this->artisan('payments:remind');
        $this->assertSame(1, MessageLog::count());
        $eraser = app(\App\Privacy\PeopleEraser::class);

        // By the WhatsApp number alone: the number comes off, and the account stays.
        $said = $eraser->erase(new ErasureRequest(['phone' => '+254 722 000 111']));
        $this->assertStringContainsStringIgnoringCase('their number taken off WhatsApp reminders', $said);
        $this->assertNull($this->achieng->fresh()->whatsapp_number);
        $this->assertSame('achieng@example.com', $this->achieng->fresh()->email);
        $this->assertSame(0, MessageLog::count());

        // By email: the messages are found by the numbers they had.
        $this->ask($this->achieng->fresh(), '0722 000 111');
        MessageLog::create(['channel' => 'whatsapp', 'recipient' => '254722000111', 'status' => 'sent', 'body' => 'Example']);
        MessageLog::create(['channel' => 'sms', 'recipient' => '254712345902', 'status' => 'sent', 'body' => 'Example']);
        MessageLog::create(['channel' => 'sms', 'recipient' => '254700111222', 'status' => 'sent', 'body' => 'Someone else’s']);
        $eraser->erase(new ErasureRequest(['email' => 'achieng@example.com']));
        $this->assertSame(['254700111222'], MessageLog::pluck('recipient')->all());
        $this->assertNull(DB::table('users')->where('id', $this->achieng->id)->value('whatsapp_number'));
    }

    public function test_the_templates_fit_metas_rules(): void
    {
        $this->assertLessThanOrEqual(60, mb_strlen(config('whatsapp.footer')));
        $this->assertLessThanOrEqual(25, mb_strlen(config('whatsapp.button.text')));
        foreach (config('whatsapp.templates') as $name => $t) {
            $this->assertMatchesRegularExpression('/^[a-z0-9_]+$/', $name);
            $this->assertLessThanOrEqual(1024, mb_strlen($t['body']));
            // Meta refuses a body that starts or ends with a filled-in value.
            $this->assertDoesNotMatchRegularExpression('/^\{\{|\}\}\W*$/', $t['body']);
            $this->assertSame(count($t['example']), preg_match_all('/\{\{\d\}\}/', $t['body']));
        }
        $this->artisan('whatsapp:templates')->expectsOutputToContain('mkr_sign')->assertSuccessful();
    }

    public function test_without_a_token_nothing_can_leave(): void
    {
        $this->assertSame(LogGateway::class, config('okjt.whatsapp.gateway'));
        $this->app->forgetInstance(WhatsAppGateway::class);
        $this->app->bind(WhatsAppGateway::class, LogGateway::class);
        $this->actingAs($this->achieng, 'sanctum')->getJson('/api/work')->assertJsonPath('data.whatsapp.ready', false);
        config(['okjt.whatsapp.token' => 'x', 'okjt.whatsapp.phone_number_id' => null]);
        $this->app->bind(WhatsAppGateway::class, CloudApiGateway::class);
        $this->getJson('/api/work')->assertJsonPath('data.whatsapp.ready', false);
    }
}
