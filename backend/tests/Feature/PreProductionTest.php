<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\JobPerson;
use App\Models\ShortlistOption;
use App\Models\User;
use App\Privacy\DroppedOptionsRetention;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** Before the shoot: shortlists of places and people, and the mood board. */
class PreProductionTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private array $h;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        Mail::fake();
        Notification::fake();
        $this->owner = User::create(['name' => 'Wanjiru', 'email' => 'owner@example.com', 'password' => 'secret-password']);
        $this->owner->forceFill(['email_verified_at' => now()])->save();
        Account::create(['name' => 'Example Studio'])->members()->attach($this->owner->id, ['role' => 'owner']);
        $this->actingAs($this->owner, 'sanctum');
        $this->h = ['X-Workspace' => $this->postJson('/api/jobs', ['name' => 'Coastal Linen summer'])->json('data.slug')];
    }

    private function add(array $data)
    {
        return $this->post('/api/shortlists', $data, $this->h + ['Accept' => 'application/json']);
    }

    public function test_options_are_chosen_or_dropped_with_who_and_when_and_a_chosen_place_goes_on_the_brief(): void
    {
        $beach = $this->add(['kind' => 'location', 'name' => 'Example beach house, Diani', 'link' => 'https://example.com/house', 'photo' => UploadedFile::fake()->image('house.jpg')])
            ->assertCreated()->assertJsonPath('data.has_photo', true)->json('data.id');
        $this->add(['kind' => 'location', 'name' => 'Example rooftop', 'link' => 'not a link'])->assertStatus(422)->assertJsonValidationErrors('link');
        $this->get("/api/shortlists/$beach/photo", $this->h)->assertOk();

        $this->postJson("/api/shortlists/$beach/use", [], $this->h)->assertStatus(422)->assertJsonPath('message', 'Choose it first.');
        $this->postJson("/api/shortlists/$beach/decide", ['status' => 'chosen', 'note' => 'The client liked the light'], $this->h)->assertOk()
            ->assertJsonPath('data.decided_by', 'Wanjiru')->assertJsonPath('data.decision_note', 'The client liked the light');
        $this->postJson("/api/shortlists/$beach/use", [], $this->h)->assertOk()->assertJsonPath('message', 'Example beach house, Diani is the shoot’s place on the brief.');
        $this->getJson('/api/brief', $this->h)->assertJsonPath('data.location', 'Example beach house, Diani');

        $this->postJson("/api/shortlists/$beach/decide", ['status' => 'option'], $this->h)->assertOk()->assertJsonPath('data.decided_by', null);
    }

    public function test_a_chosen_person_joins_the_job_once(): void
    {
        $id = $this->add(['kind' => 'talent', 'name' => 'Achieng O.', 'part' => 'model'])->assertCreated()->json('data.id');
        $this->postJson("/api/shortlists/$id/decide", ['status' => 'chosen'], $this->h)->assertOk();
        $this->postJson("/api/shortlists/$id/use", [], $this->h)->assertOk();
        $this->postJson("/api/shortlists/$id/use", [], $this->h)->assertStatus(422)->assertJsonPath('message', 'Achieng O. is already on the job.');
        $person = $this->getJson('/api/people', $this->h)->json('data.0');
        $this->assertSame(['Achieng O.', 'model', 0, 5], [$person['name'], $person['part'], $person['day_rate'], $person['tax_percent']]);
    }

    public function test_viewers_see_the_shortlists_but_change_nothing(): void
    {
        $id = $this->add(['kind' => 'talent', 'name' => 'Achieng O.'])->json('data.id');
        $viewer = User::create(['name' => 'Viewer', 'email' => 'viewer@example.com', 'password' => 'secret-password']);
        $viewer->forceFill(['email_verified_at' => now()])->save();
        $viewer->setRoleIn(\App\Models\Job::where('slug', $this->h['X-Workspace'])->first(), 'viewer');
        $this->actingAs($viewer, 'sanctum');
        $this->getJson('/api/shortlists', $this->h)->assertOk()->assertJsonPath('data.can_edit', false)->assertJsonCount(1, 'data.options');
        $this->postJson("/api/shortlists/$id/decide", ['status' => 'chosen'], $this->h)->assertForbidden();
    }

    public function test_dropped_options_and_their_photos_go_after_90_days(): void
    {
        $id = $this->add(['kind' => 'talent', 'name' => 'Example person', 'photo' => UploadedFile::fake()->image('p.jpg')])->json('data.id');
        $this->add(['kind' => 'talent', 'name' => 'Kept person']);
        $this->postJson("/api/shortlists/$id/decide", ['status' => 'dropped'], $this->h)->assertOk();
        $path = ShortlistOption::withoutGlobalScopes()->find($id)->photo_path;

        $this->travel(91)->days();
        $this->assertSame(1, (new DroppedOptionsRetention)->purge());
        $this->assertSame(['Kept person'], ShortlistOption::withoutGlobalScopes()->pluck('name')->all());
        Storage::disk('local')->assertMissing($path);
    }

    public function test_the_mood_board_is_on_the_link_and_people_mark_it_seen(): void
    {
        $this->post('/api/mood', ['caption' => 'Evening light'], $this->h + ['Accept' => 'application/json'])->assertStatus(422)->assertJsonValidationErrors('photo');
        $photo = $this->post('/api/mood', ['caption' => 'Evening light', 'photo' => UploadedFile::fake()->image('m.jpg')], $this->h + ['Accept' => 'application/json'])->assertCreated()->json('data.id');
        $this->postJson('/api/mood', ['link' => 'https://example.com/board'], $this->h)->assertCreated();

        // On the job's link, for anyone with it.
        $token = $this->getJson('/api/job-link', $this->h)->json('data.token');
        $this->getJson("/api/link/$token")->assertJsonCount(2, 'data.mood')->assertJsonPath('data.mood.0.caption', 'Evening light');
        $this->get("/api/link/$token/mood/$photo")->assertOk();
        $this->get('/api/link/not-a-token/mood/'.$photo)->assertNotFound();

        // A model on the job marks it seen from their job page.
        $this->postJson('/api/people', ['name' => 'Achieng O.', 'part' => 'model', 'email' => 'achieng@example.com', 'day_rate' => 15000, 'usage_fee' => 0], $this->h)->assertCreated();
        $model = User::create(['name' => 'Achieng O.', 'email' => 'achieng@example.com', 'password' => 'secret-password']);
        $model->forceFill(['email_verified_at' => now()])->save();
        JobPerson::withoutGlobalScopes()->where('email', 'achieng@example.com')->update(['user_id' => $model->id]);
        $this->getJson('/api/mood', $this->h)->assertJsonPath('data.people.0.seen_at', null);

        $this->actingAs($model, 'sanctum');
        $slug = $this->h['X-Workspace'];
        $this->getJson("/api/work/$slug")->assertJsonPath('data.mood.asked', true)->assertJsonPath('data.mood.up_to_date', false);
        $this->postJson("/api/work/$slug/mood-seen")->assertOk()->assertJsonPath('data.up_to_date', true);

        // Something new on the board asks them to look again.
        $this->travel(1)->minutes();
        $this->actingAs($this->owner, 'sanctum');
        $this->getJson('/api/mood', $this->h)->assertJsonPath('data.people.0.up_to_date', true);
        $this->postJson('/api/mood', ['link' => 'https://example.com/more'], $this->h)->assertCreated();
        $this->getJson('/api/mood', $this->h)->assertJsonPath('data.people.0.up_to_date', false);
    }
}
