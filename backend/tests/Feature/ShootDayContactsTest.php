<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Job;
use App\Models\JobPerson;
use App\Models\User;
use App\Support\KenyanPhone;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/**
 * The shoot day's phone numbers: your M-Pesa number, which only you enter
 * and only those who may see the fees read; and the contact on set, whom
 * everyone on the job can call, never anyone on the public link.
 */
class ShootDayContactsTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $achieng;

    private array $h;

    private string $slug;

    private array $ids = [];

    protected function setUp(): void
    {
        parent::setUp();
        Notification::fake();
        $this->owner = $this->user('owner@example.com', 'Wanjiru Owner');
        $this->slug = $this->actingAs($this->owner, 'sanctum')->postJson('/api/jobs', ['name' => 'Coastal Linen'])->json('data.slug');
        $this->h = ['X-Workspace' => $this->slug];
        foreach ([
            ['name' => 'Achieng O.', 'part' => 'model', 'email' => 'achieng@example.com', 'day_rate' => 15000, 'usage_fee' => 10000],
            ['name' => 'Nia W.', 'part' => 'crew', 'role' => 'Photographer', 'phone' => '0712 345 902', 'day_rate' => 30000, 'usage_fee' => 7000],
            ['name' => 'Brian K.', 'part' => 'model', 'day_rate' => 15000, 'usage_fee' => 10000],
        ] as $p) {
            $this->ids[$p['name']] = $this->postJson('/api/people', $p, $this->h)->assertCreated()->json('data.id');
        }
        // Achieng has an account (as signing from the link would give her).
        $this->achieng = $this->user('achieng@example.com', 'Achieng O.');
        JobPerson::withoutGlobalScopes()->whereKey($this->ids['Achieng O.'])->update(['user_id' => $this->achieng->id]);
    }

    private function user(string $email, string $name): User
    {
        $user = User::create(['name' => $name, 'email' => $email, 'password' => 'secret-password']);
        $user->forceFill(['email_verified_at' => now()])->save();
        Account::create(['name' => $name])->members()->attach($user->id, ['role' => 'owner']);

        return $user;
    }

    public function test_kenyan_mobile_numbers_are_read_however_they_are_written(): void
    {
        foreach (['0712 345 678', '+254 712 345 678', '254712345678', '712345678', '0712-345-678'] as $written) {
            $this->assertSame('254712345678', KenyanPhone::normalise($written), $written);
        }
        $this->assertSame('254110345678', KenyanPhone::normalise('0110 345 678'));
        foreach (['', '12345', '0812 345 678', '0712 345 67', '+44 7700 900123'] as $wrong) {
            $this->assertNull(KenyanPhone::normalise($wrong), $wrong);
        }
        $this->assertSame('0712 345 678', KenyanPhone::display('254712345678'));
        $this->assertSame('07** *** 902', KenyanPhone::masked('+254 712 345 902'));
        $this->assertSame('01** *** 678', KenyanPhone::masked('0110345678'));
        $this->assertSame('+** **** ***123', KenyanPhone::masked('+44 7700 900123'));
        $this->assertNull(KenyanPhone::masked(null));
        $this->assertNull(KenyanPhone::display(null));
    }

    public function test_you_give_your_own_mpesa_number_and_only_those_who_see_fees_read_it(): void
    {
        $url = "/api/work/{$this->slug}/mpesa";
        $this->actingAs($this->achieng, 'sanctum');
        $this->putJson($url, ['number' => '0812 345 678'])->assertUnprocessable()
            ->assertJsonPath('errors.number.0', 'Write your M-Pesa number as a Kenyan mobile number, like 0712 345 678.');
        $this->putJson($url, ['number' => '+254 722 000 111'])->assertOk()->assertJsonPath('data.mpesa', '0722 000 111');
        $this->getJson("/api/work/{$this->slug}")->assertOk()->assertJsonPath('data.you.mpesa', '0722 000 111');

        // Kept encrypted.
        $raw = DB::table('job_people')->where('id', $this->ids['Achieng O.'])->value('mpesa_number');
        $this->assertStringNotContainsString('722000111', $raw);

        // The owner reads it on Payments, not in the list of people or the history, and can't set it.
        $this->actingAs($this->owner, 'sanctum');
        $people = collect($this->getJson('/api/payments', $this->h)->json('data.people'))->keyBy('name');
        $this->assertSame('0722 000 111', $people['Achieng O.']['mpesa']);
        $this->assertNull($people['Brian K.']['mpesa']);
        $this->assertStringNotContainsString('722', $this->getJson('/api/people', $this->h)->getContent());
        $this->assertStringNotContainsString('mpesa', $this->getJson('/api/revisions', $this->h)->getContent());
        $this->putJson("/api/people/{$this->ids['Achieng O.']}", ['name' => 'Achieng O.', 'part' => 'model', 'day_rate' => 15000, 'usage_fee' => 10000, 'mpesa_number' => '254700000000'], $this->h)->assertOk();
        $this->assertSame('254722000111', JobPerson::withoutGlobalScopes()->find($this->ids['Achieng O.'])->mpesa_number);

        // A viewer who may not see the fees doesn't get it.
        $viewer = $this->user('viewer@example.com', 'Viewer');
        $viewer->setRoleIn(Job::where('slug', $this->slug)->first(), 'viewer');
        $this->assertStringNotContainsString('722', $this->actingAs($viewer, 'sanctum')->getJson('/api/payments', $this->h)->getContent());

        // Only someone in the job gives a number for it.
        $this->actingAs($this->owner, 'sanctum')->putJson($url, ['number' => '0712 345 678'])->assertNotFound();
        $this->actingAs($this->user('stranger@example.com', 'Stranger'), 'sanctum')->putJson($url, ['number' => '0712 345 678'])->assertNotFound();
    }

    public function test_everyone_on_the_job_sees_the_contact_on_set_and_the_link_does_not(): void
    {
        $this->actingAs($this->achieng, 'sanctum')->getJson("/api/work/{$this->slug}")->assertOk()->assertJsonPath('data.contact', null);

        $this->actingAs($this->owner, 'sanctum');
        $this->putJson('/api/call-sheet/contact', ['person_id' => $this->ids['Brian K.']], $this->h)->assertUnprocessable()
            ->assertJsonPath('errors.person_id.0', 'Add a phone number for Brian K. first, in People and fees.');
        $this->putJson('/api/call-sheet/contact', ['person_id' => 999999], $this->h)->assertUnprocessable();
        $this->putJson('/api/call-sheet/contact', ['person_id' => $this->ids['Nia W.']], $this->h)->assertOk()
            ->assertJsonPath('message', 'Nia W. is the contact on set.');
        $this->getJson('/api/call-sheet/contact', $this->h)->assertJsonPath('data.person_id', $this->ids['Nia W.']);

        // Masked, as the prototype shows it: the full number stays inside the job's dashboard.
        $work = $this->actingAs($this->achieng, 'sanctum')->getJson("/api/work/{$this->slug}")->assertOk()
            ->assertJsonPath('data.contact', ['name' => 'Nia W.', 'part' => 'crew', 'role' => 'Photographer', 'phone' => '07** *** 902']);
        $this->assertStringNotContainsString('345', $work->getContent());
        // The full number, only when someone on the job asks to see it.
        $this->postJson("/api/work/{$this->slug}/contact")->assertOk()->assertJsonPath('data.phone', '0712 345 902');
        $this->actingAs($this->owner, 'sanctum')->postJson("/api/work/{$this->slug}/contact")->assertOk();
        $this->actingAs($this->user('stranger@example.com', 'Stranger'), 'sanctum')->postJson("/api/work/{$this->slug}/contact")->assertNotFound();
        $token = $this->actingAs($this->owner, 'sanctum')->getJson('/api/job-link', $this->h)->json('data.token');
        $this->app['auth']->forgetGuards();
        $this->assertStringNotContainsString('902', $this->getJson("/api/link/{$token}")->assertOk()->getContent());

        // Viewers can't change it; taking the contact off the job clears it.
        $viewer = $this->user('viewer@example.com', 'Viewer');
        $viewer->setRoleIn(Job::where('slug', $this->slug)->first(), 'viewer');
        $this->actingAs($viewer, 'sanctum')->putJson('/api/call-sheet/contact', ['person_id' => null], $this->h)->assertForbidden();
        $this->actingAs($this->owner, 'sanctum')->deleteJson("/api/people/{$this->ids['Nia W.']}", [], $this->h)->assertOk();
        $this->actingAs($this->achieng, 'sanctum')->getJson("/api/work/{$this->slug}")->assertJsonPath('data.contact', null);
        $this->postJson("/api/work/{$this->slug}/contact")->assertNotFound();
    }
}
