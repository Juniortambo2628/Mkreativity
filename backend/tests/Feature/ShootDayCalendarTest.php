<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\JobPerson;
use App\Models\User;
use App\Support\Ics;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** The shoot day as a calendar file (GET /work/{slug}/calendar). */
class ShootDayCalendarTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $achieng;

    private array $h;

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner = $this->user('owner@example.com', 'Owner');
        $this->h = ['X-Workspace' => $this->actingAs($this->owner, 'sanctum')->postJson('/api/jobs', ['name' => 'Coastal Linen'])->json('data.slug')];
        $this->putJson('/api/brief', ['purpose' => 'Example: adverts', 'kind' => 'Photo shoot', 'shoot_on' => '2027-01-03', 'location' => 'Diani',
            'platforms' => ['Instagram'], 'countries' => ['Kenya'], 'usage_starts_on' => '2027-01-01', 'usage_ends_on' => '2027-06-30'], $this->h)->assertOk();
        $achieng = $this->postJson('/api/people', ['name' => 'Achieng O.', 'part' => 'model', 'email' => 'achieng@example.com', 'day_rate' => 15000, 'usage_fee' => 10000], $this->h)->json('data.id');
        $nia = $this->postJson('/api/people', ['name' => 'Nia W.', 'part' => 'crew', 'phone' => '0712 345 902', 'day_rate' => 30000, 'usage_fee' => 7000], $this->h)->json('data.id');
        $this->putJson('/api/call-sheet/contact', ['person_id' => $nia], $this->h)->assertOk();
        $this->achieng = $this->user('achieng@example.com', 'Achieng O.');
        JobPerson::withoutGlobalScopes()->whereKey($achieng)->update(['user_id' => $this->achieng->id]);
    }

    private function user(string $email, string $name): User
    {
        $user = User::create(['name' => $name, 'email' => $email, 'password' => 'secret-password']);
        $user->forceFill(['email_verified_at' => now()])->save();
        Account::create(['name' => $name])->members()->attach($user->id, ['role' => 'owner']);

        return $user;
    }

    private function calendar(User $as): \Illuminate\Testing\TestResponse
    {
        $this->app['auth']->forgetGuards();

        return $this->actingAs($as, 'sanctum')->get("/api/work/{$this->h['X-Workspace']}/calendar", ['Accept' => 'application/json']);
    }

    public function test_before_the_call_sheet_the_shoot_day_is_one_all_day_event(): void
    {
        $res = $this->calendar($this->achieng)->assertOk()->assertHeader('Content-Type', 'text/calendar; charset=utf-8');
        $this->assertStringContainsString('attachment; filename="coastal-linen-shoot-day.ics"', $res->headers->get('Content-Disposition'));
        $ics = $res->getContent();
        $this->assertStringContainsString("DTSTART;VALUE=DATE:20270103\r\n", $ics);
        $this->assertStringContainsString("SUMMARY:Shoot day · Coastal Linen\r\n", $ics);
        $this->assertStringContainsString('07** *** 902', $ics);
        $this->assertStringNotContainsString('345 902', $ics);
        $this->assertStringNotContainsString('0712', $ics);
    }

    public function test_each_call_sheet_item_is_an_event_at_its_kenyan_time(): void
    {
        $this->actingAs($this->owner, 'sanctum')->postJson('/api/call-sheet', ['starts_at' => '2027-01-03T07:30', 'ends_at' => '2027-01-03T08:30', 'title' => 'Hair and make-up', 'location' => 'Villa 2', 'notes' => 'Bring flat shoes; water is provided'], $this->h)->assertCreated();
        $this->postJson('/api/call-sheet', ['starts_at' => '2027-01-03T09:00', 'ends_at' => '2027-01-03T12:00', 'title' => 'Beach looks'], $this->h)->assertCreated();

        $ics = $this->calendar($this->achieng)->assertOk()->getContent();
        $this->assertSame(2, substr_count($ics, 'BEGIN:VEVENT'));
        $this->assertStringContainsString("DTSTART:20270103T043000Z\r\nDTEND:20270103T053000Z", $ics);
        $this->assertStringContainsString("LOCATION:Villa 2\r\n", $ics);
        $this->assertStringContainsString("LOCATION:Diani\r\n", $ics);   // the brief's place when the item has none
        $this->assertStringContainsString('Bring flat shoes\; water is provided', str_replace("\r\n ", '', $ics));
        foreach (explode("\r\n", $ics) as $line) {
            $this->assertLessThanOrEqual(75, strlen($line));
        }
    }

    public function test_only_people_on_the_job_get_it(): void
    {
        $this->calendar($this->user('stranger@example.com', 'Stranger'))->assertNotFound();
    }

    public function test_text_is_escaped_and_long_lines_fold(): void
    {
        $this->assertSame('a\,b\;c\\\\d\ne', Ics::text("a,b;c\\d\ne"));
        $folded = Ics::fold(str_repeat('é', 50));
        $this->assertSame(str_repeat('é', 50), str_replace("\r\n ", '', $folded));
        foreach (explode("\r\n", $folded) as $line) {
            $this->assertLessThanOrEqual(75, strlen($line));
        }
    }
}
