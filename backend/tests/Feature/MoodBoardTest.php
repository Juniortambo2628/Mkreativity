<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Job;
use App\Models\JobPerson;
use App\Models\MoodItem;
use App\Models\User;
use App\Privacy\PeopleEraser;
use App\Support\MoodLayout;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Okjt\Kit\Privacy\ErasureRequest;
use Tests\TestCase;

/** The mood board: its pieces, arranging them, and the team working on it together. */
class MoodBoardTest extends TestCase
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
        $this->owner = $this->person('Wanjiru');
        Account::create(['name' => 'Example Studio'])->members()->attach($this->owner->id, ['role' => 'owner']);
        $this->actingAs($this->owner, 'sanctum');
        $this->h = ['X-Workspace' => $this->postJson('/api/jobs', ['name' => 'Coastal Linen summer'])->json('data.slug'), 'Accept' => 'application/json'];
    }

    private function person(string $name): User
    {
        $user = User::create(['name' => $name, 'email' => strtolower($name).'@example.com', 'password' => 'secret-password']);
        $user->forceFill(['email_verified_at' => now()])->save();

        return $user;
    }

    private function join(string $name, string $role): User
    {
        $user = $this->person($name);
        $user->setRoleIn(Job::where('slug', $this->h['X-Workspace'])->first(), $role);

        return $user;
    }

    private function add(array $data): array
    {
        return $this->post('/api/mood', $data, $this->h)->assertCreated()->json('data');
    }

    public function test_every_kind_of_piece_goes_on_the_board_and_says_what_it_needs(): void
    {
        $note = $this->add(['kind' => 'note', 'body' => 'Low sun only', 'tone' => 'gold']);
        $this->assertSame(['Low sun only', 'gold', null], [$note['body'], $note['tone'], $note['caption']]);
        $this->assertSame('#C2A878', $this->add(['kind' => 'palette', 'colours' => [['hex' => '#C2A878', 'name' => 'Sand']]])['colours'][0]['hex']);
        $this->add(['kind' => 'heading', 'caption' => 'Styling']);
        $this->add(['kind' => 'link', 'link' => 'https://example.com/board']);
        // A photo keeps its own shape.
        $photo = $this->add(['kind' => 'photo', 'photo' => UploadedFile::fake()->image('wide.jpg', 800, 400)]);
        $this->assertSame([480, 240], [$photo['w'], $photo['h']]);

        foreach ([
            [['kind' => 'note'], 'body'], [['kind' => 'heading'], 'caption'], [['kind' => 'section'], 'caption'], [['kind' => 'link'], 'link'],
            [['kind' => 'palette', 'colours' => []], 'colours'], [['kind' => 'palette', 'colours' => [['hex' => 'red']]], 'colours.0.hex'],
            [['kind' => 'note', 'body' => 'x', 'link' => 'https://example.com'], 'link'], [['kind' => 'video'], 'kind'], [['kind' => 'note', 'body' => 'x', 'tone' => 'neon'], 'tone'],
        ] as [$data, $field]) {
            $this->post('/api/mood', $data, $this->h)->assertStatus(422)->assertJsonValidationErrors($field);
        }
    }

    public function test_a_new_piece_covers_nothing_and_a_section_goes_behind(): void
    {
        foreach (range(1, 9) as $n) {
            $this->add(['kind' => 'note', 'body' => "Note $n"]);
        }
        $all = MoodItem::withoutGlobalScopes()->get();
        foreach ($all as $a) {
            $this->assertLessThanOrEqual(MoodLayout::WIDTH, $a->x + $a->w);
            foreach ($all as $b) {
                $apart = $a->is($b) || $a->x >= $b->x + $b->w || $b->x >= $a->x + $a->w || $a->y >= $b->y + $b->h || $b->y >= $a->y + $a->h;
                $this->assertTrue($apart, "$a->id covers $b->id");
            }
        }
        $this->assertLessThan($all->min('z'), $this->add(['kind' => 'section', 'caption' => 'Light'])['z']);
        // Dropped somewhere: it goes there, kept on the board.
        $here = $this->add(['kind' => 'note', 'body' => 'Here', 'x' => 1590, 'y' => 900]);
        $this->assertSame([1240, 900], [$here['x'], $here['y']]);
    }

    public function test_arranging_keeps_pieces_on_the_board_and_asks_nobody_to_look_again(): void
    {
        $id = $this->add(['kind' => 'note', 'body' => 'Low sun only'])['id'];
        $job = Job::where('slug', $this->h['X-Workspace'])->first();
        $revisions = DB::table('revisions')->count();
        $changed = DB::table('job_mood_items')->where('id', $id)->value('updated_at');

        $other = $this->h;
        $this->h = ['X-Workspace' => $this->postJson('/api/jobs', ['name' => 'Another job'])->json('data.slug'), 'Accept' => 'application/json'];
        $theirs = $this->add(['kind' => 'note', 'body' => 'Not yours'])['id'];
        $this->h = $other;

        $this->travel(5)->minutes();
        $move = fn ($id, $x) => ['id' => $id, 'x' => $x, 'y' => 300, 'w' => 400, 'h' => 200, 'z' => 7];
        $this->postJson('/api/mood/arrange', ['pieces' => [$move($id, 1500), $move($theirs, 0), $move(99999, 0)]], $this->h)->assertOk();
        $this->getJson('/api/mood', $this->h)->assertJsonPath('data.items.0.x', 1200)->assertJsonPath('data.items.0.y', 300)->assertJsonPath('data.items.0.z', 7);
        $this->assertNotSame(300, (int) DB::table('job_mood_items')->where('id', $theirs)->value('y'));
        $this->assertSame($changed, DB::table('job_mood_items')->where('id', $id)->value('updated_at'));
        $this->assertSame($revisions + 2, DB::table('revisions')->count()); // the other job's board and note only
        $this->assertNotNull($job);
    }

    public function test_a_copy_has_its_own_photo(): void
    {
        $id = $this->add(['kind' => 'photo', 'caption' => 'Terrace', 'photo' => UploadedFile::fake()->image('m.jpg')])['id'];
        $copy = $this->postJson("/api/mood/$id/copy", [], $this->h)->assertCreated()->assertJsonPath('data.caption', 'Terrace')->json('data.id');
        $this->deleteJson("/api/mood/$id", [], $this->h)->assertOk();
        $this->get("/api/mood/$copy/photo", $this->h)->assertOk();
    }

    public function test_viewers_comment_and_like_but_only_owners_and_editors_arrange(): void
    {
        $id = $this->add(['kind' => 'heading', 'caption' => 'Styling'])['id'];
        $viewer = $this->join('Otieno', 'viewer');
        $this->postJson("/api/mood/$id/comments", ['body' => 'More linen'], $this->h)->assertCreated();
        $owners = DB::table('job_mood_comments')->value('id');

        $this->actingAs($viewer, 'sanctum');
        $this->postJson('/api/mood', ['kind' => 'note', 'body' => 'x'], $this->h)->assertForbidden();
        $this->postJson('/api/mood/arrange', ['pieces' => []], $this->h)->assertForbidden();
        $this->postJson("/api/mood/$id/copy", [], $this->h)->assertForbidden();
        $this->postJson("/api/mood/$id/like", [], $this->h)->assertOk();
        $this->postJson("/api/mood/$id/comments", ['body' => ''], $this->h)->assertStatus(422);
        $this->postJson("/api/mood/$id/comments", ['body' => 'I love this'], $this->h)->assertCreated();
        $this->deleteJson("/api/mood/comments/$owners", [], $this->h)->assertForbidden();
        $this->getJson('/api/mood', $this->h)->assertJsonPath('data.can_edit', false)
            ->assertJsonPath('data.items.0.likes', 1)->assertJsonPath('data.items.0.liked', true)
            ->assertJsonPath('data.items.0.comments.1.body', 'I love this')->assertJsonPath('data.items.0.comments.1.mine', true)->assertJsonPath('data.items.0.comments.0.by', 'Wanjiru');
        $this->postJson("/api/mood/$id/like", [], $this->h)->assertOk();
        $this->getJson('/api/mood', $this->h)->assertJsonPath('data.items.0.likes', 0);

        // The team's words stay with the team.
        $this->actingAs($this->owner, 'sanctum');
        $token = $this->getJson('/api/job-link', $this->h)->json('data.token');
        $public = $this->getJson("/api/link/$token")->assertJsonPath('data.mood.0.caption', 'Styling')->json('data.mood.0');
        $this->assertSame([], array_intersect(['comments', 'likes', 'by', 'liked'], array_keys($public)));
        $this->assertStringNotContainsString('Otieno', json_encode($public));

        $theirs = DB::table('job_mood_comments')->where('user_id', $viewer->id)->value('id');
        $this->deleteJson("/api/mood/comments/$theirs", [], $this->h)->assertOk();
    }

    public function test_each_sees_who_else_is_on_the_board_and_on_which_piece(): void
    {
        $id = $this->add(['kind' => 'heading', 'caption' => 'Styling'])['id'];
        $editor = $this->join('Otieno', 'editor');
        $this->actingAs($editor, 'sanctum');
        $this->getJson("/api/mood?on=$id", $this->h)->assertJsonPath('data.here', []);
        $this->actingAs($this->owner, 'sanctum');
        $this->getJson('/api/mood', $this->h)->assertJsonPath('data.here.0.name', 'Otieno')->assertJsonPath('data.here.0.item', $id);
        $this->travel(20)->seconds();
        $this->getJson('/api/mood', $this->h)->assertJsonPath('data.here', []);
    }

    public function test_what_someone_said_goes_when_their_details_are_deleted(): void
    {
        $id = $this->add(['kind' => 'heading', 'caption' => 'Styling'])['id'];
        $viewer = $this->join('Otieno', 'viewer');
        $this->actingAs($viewer, 'sanctum');
        $this->postJson("/api/mood/$id/comments", ['body' => 'Call me'], $this->h)->assertCreated();
        $this->postJson("/api/mood/$id/like", [], $this->h)->assertOk();

        (new PeopleEraser)->erase(new ErasureRequest(['email' => 'otieno@example.com']));

        $this->assertSame([0, 0], [DB::table('job_mood_comments')->count(), DB::table('job_mood_likes')->count()]);
    }

    public function test_a_notes_words_are_found_by_the_search(): void
    {
        $id = $this->add(['kind' => 'note', 'body' => 'Low sun, linen in the wind'])['id'];
        $this->getJson('/api/search?q=linen', $this->h)->assertJsonFragment(['type' => 'mood', 'id' => $id, 'title' => 'Low sun, linen in the wind']);
    }

    public function test_a_job_has_several_boards_and_only_the_shared_ones_are_on_its_link(): void
    {
        $first = $this->add(['kind' => 'note', 'body' => 'Low sun only']);
        $styling = $this->postJson('/api/mood/boards', ['name' => 'Styling', 'shared' => false], $this->h)->assertCreated()->json('data');
        $secret = $this->add(['kind' => 'photo', 'photo' => UploadedFile::fake()->image('dress.jpg', 400, 500), 'board' => $styling['id'], 'x' => 20, 'y' => 20, 'w' => 355, 'h' => 444]);
        $this->assertSame([$styling['id'], 20, 355, 444], [$secret['board'], $secret['x'], $secret['w'], $secret['h']]);

        $this->getJson('/api/mood', $this->h)->assertJsonPath('data.board', $first['board'])->assertJsonCount(1, 'data.items')
            ->assertJsonPath('data.boards.0', ['id' => $first['board'], 'name' => 'The Look', 'shared' => true, 'count' => 1])->assertJsonPath('data.boards.1.shared', false);
        $this->getJson('/api/mood?board='.$styling['id'], $this->h)->assertJsonPath('data.items.0.id', $secret['id']);

        $token = Job::where('slug', $this->h['X-Workspace'])->first()->linkToken();
        $link = fn () => $this->getJson("/api/link/$token")->assertOk();
        $link()->assertJsonCount(1, 'data.mood')->assertJsonPath('data.mood_boards', [['id' => $first['board'], 'name' => 'The Look']]);
        $this->get("/api/link/$token/mood/{$secret['id']}")->assertNotFound();
        // Put on the link, then taken off it.
        $this->postJson("/api/mood/boards/{$styling['id']}", ['name' => 'Styling', 'shared' => true], $this->h)->assertOk();
        $link()->assertJsonCount(2, 'data.mood')->assertJsonCount(2, 'data.mood_boards');
        $this->get("/api/link/$token/mood/{$secret['id']}")->assertOk();
        $this->postJson("/api/mood/boards/{$styling['id']}", ['name' => 'Styling', 'shared' => false], $this->h)->assertOk();
        $this->get("/api/link/$token/mood/{$secret['id']}")->assertNotFound();

        // Deleted: its pieces and their photos go with it, and the other board stays.
        $path = MoodItem::withoutGlobalScopes()->find($secret['id'])->photo_path;
        Storage::disk('local')->assertExists($path);
        $this->deleteJson("/api/mood/boards/{$styling['id']}", [], $this->h)->assertOk();
        Storage::disk('local')->assertMissing($path);
        $this->assertSame([$first['id']], MoodItem::withoutGlobalScopes()->pluck('id')->all());
        $this->post('/api/mood', ['kind' => 'note', 'body' => 'Late', 'board' => $styling['id']], $this->h)->assertStatus(422);
        $this->getJson('/api/mood?board='.$styling['id'], $this->h)->assertJsonPath('data.board', $first['board']);
    }

    public function test_the_crew_is_asked_to_look_only_at_what_is_on_the_link(): void
    {
        $this->add(['kind' => 'note', 'body' => 'Low sun only']);
        $crew = $this->person('Otieno');
        JobPerson::withoutGlobalScopes()->forceCreate(['job_id' => Job::where('slug', $this->h['X-Workspace'])->value('id'), 'name' => 'Otieno', 'email' => $crew->email, 'part' => 'crew', 'user_id' => $crew->id]);
        $slug = $this->h['X-Workspace'];
        $seen = fn () => $this->actingAs($crew, 'sanctum')->getJson("/api/work/$slug")->assertOk()->json('data.mood.up_to_date');
        $this->actingAs($crew, 'sanctum')->postJson("/api/work/$slug/mood-seen")->assertOk();
        $this->assertTrue($seen());

        $this->travel(5)->minutes();
        $this->actingAs($this->owner, 'sanctum');
        $board = $this->postJson('/api/mood/boards', ['name' => 'Ideas', 'shared' => false, 'example' => 'city'], $this->h)->json('data.id');
        $this->assertTrue($seen()); // the team's only, so far
        $this->actingAs($this->owner, 'sanctum')->postJson("/api/mood/boards/$board", ['name' => 'Ideas', 'shared' => true], $this->h)->assertOk();
        $this->assertFalse($seen());
    }

    public function test_every_example_makes_a_board_that_fits_together(): void
    {
        $examples = $this->getJson('/api/mood/examples', $this->h)->assertOk()->json('data');
        $this->assertGreaterThanOrEqual(4, count($examples));
        foreach ($examples as $x) {
            $board = $this->postJson('/api/mood/boards', ['name' => $x['name'], 'shared' => false, 'example' => $x['id']], $this->h)->assertCreated()->json('data.id');
            $items = MoodItem::withoutGlobalScopes()->where('mood_board_id', $board)->get();
            $this->assertCount(count($x['items']), $items);
            $loose = $items->where('kind', '!=', 'section');
            foreach ($items as $a) {
                $this->assertSame(['x' => $a->x, 'w' => $a->w], array_intersect_key(MoodLayout::fit($a->only('x', 'y', 'w', 'h')), ['x' => 1, 'w' => 1]));
                $a->photo_path && Storage::disk('local')->assertExists($a->photo_path);
                $within = $items->where('kind', 'section')->first(fn ($s) => $a->y >= $s->y && $a->y + $a->h <= $s->y + $s->h);
                $this->assertNotNull($within, "{$x['id']}: $a->caption is outside its section");
            }
            foreach ($loose as $a) {
                foreach ($loose as $b) {
                    $this->assertTrue($a->is($b) || $a->x >= $b->x + $b->w || $b->x >= $a->x + $a->w || $a->y >= $b->y + $b->h || $b->y >= $a->y + $a->h, "{$x['id']}: $a->caption covers $b->caption");
                }
            }
        }
        $this->get('/api/mood/examples/beach-walk/photo', $this->h)->assertOk()->assertHeader('Content-Type', 'image/webp');
        $this->get('/api/mood/examples/..%2F..%2F.env/photo', $this->h)->assertNotFound();
        // Its photos are the board's own: deleting it leaves the example as it was.
        $this->deleteJson("/api/mood/boards/$board", [], $this->h)->assertOk();
        $this->get('/api/mood/examples/sound-room/photo', $this->h)->assertOk();
    }

    public function test_several_come_off_at_once_and_only_from_your_own_job(): void
    {
        $theirs = $this->add(['kind' => 'note', 'body' => 'Not yours']);
        $this->h['X-Workspace'] = $this->postJson('/api/jobs', ['name' => 'Another job'])->json('data.slug');
        $mine = array_map(fn ($n) => $this->add(['kind' => 'note', 'body' => "Note $n"])['id'], range(1, 3));
        $this->postJson('/api/mood/take-off', ['ids' => [$mine[0], $mine[1], $theirs['id'], 99999]], $this->h)->assertOk();
        $this->assertSame([$theirs['id'], $mine[2]], MoodItem::withoutGlobalScopes()->orderBy('id')->pluck('id')->all());
        $this->post('/api/mood', ['kind' => 'note', 'body' => 'x', 'board' => $theirs['board']], $this->h)->assertStatus(422);
        $this->postJson("/api/mood/boards/{$theirs['board']}", ['name' => 'Mine now', 'shared' => true], $this->h)->assertNotFound();
        $this->deleteJson("/api/mood/boards/{$theirs['board']}", [], $this->h)->assertNotFound();
    }

    public function test_viewers_look_at_every_board_but_make_none_and_there_is_a_most(): void
    {
        $board = $this->add(['kind' => 'note', 'body' => 'Low sun only'])['board'];
        foreach (range(2, 12) as $n) {
            $this->postJson('/api/mood/boards', ['name' => "Board $n", 'shared' => false], $this->h)->assertCreated();
        }
        $this->postJson('/api/mood/boards', ['name' => 'One more', 'shared' => false], $this->h)->assertStatus(422)->assertJsonValidationErrors('name');
        $this->actingAs($this->join('Achieng', 'viewer'), 'sanctum');
        $this->getJson('/api/mood', $this->h)->assertOk()->assertJsonCount(12, 'data.boards');
        $this->postJson('/api/mood/boards', ['name' => 'Mine', 'shared' => false], $this->h)->assertForbidden();
        $this->deleteJson("/api/mood/boards/$board", [], $this->h)->assertForbidden();
        $this->postJson('/api/mood/take-off', ['ids' => [1]], $this->h)->assertForbidden();
    }

    public function test_a_piece_brought_back_after_its_board_is_gone_goes_on_the_first(): void
    {
        $first = $this->add(['kind' => 'note', 'body' => 'Low sun only'])['board'];
        $ideas = $this->postJson('/api/mood/boards', ['name' => 'Ideas', 'shared' => false], $this->h)->json('data.id');
        $piece = $this->add(['kind' => 'note', 'body' => 'Bring me back', 'board' => $ideas]);
        $this->deleteJson("/api/mood/{$piece['id']}", [], $this->h)->assertOk();
        $this->deleteJson("/api/mood/boards/$ideas", [], $this->h)->assertOk();
        $revision = DB::table('revisions')->where('subject_id', $piece['id'])->where('action', 'deleted')->where('subject_type', 'like', '%MoodItem%')->value('id');
        $this->postJson("/api/revisions/$revision/restore", [], $this->h)->assertSuccessful();
        $this->assertSame($first, (int) MoodItem::withoutGlobalScopes()->where('body', 'Bring me back')->value('mood_board_id'));
    }
}
