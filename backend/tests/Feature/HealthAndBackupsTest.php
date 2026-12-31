<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Job;
use App\Models\User;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;
use Mockery;
use Okjt\Kit\Backups\BackupService;
use Tests\TestCase;

/** The nightly backup, the health page (/admin/health) and browser errors. */
class HealthAndBackupsTest extends TestCase
{
    use RefreshDatabase;

    private string $storage;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();
        $this->storage = sys_get_temp_dir().'/mkr-backups-'.uniqid();
        $this->app->useStoragePath($this->storage);
        $this->owner = User::create(['name' => 'Owner', 'email' => 'owner@example.com', 'password' => 'secret-password']);
        $this->owner->forceFill(['email_verified_at' => now()])->save();
        Account::create(['name' => 'Owner'])->members()->attach($this->owner->id, ['role' => 'owner']);
        $this->actingAs($this->owner, 'sanctum')->postJson('/api/jobs', ['name' => 'Coastal Linen'])->assertCreated();
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->storage);
        parent::tearDown();
    }

    public function test_a_backup_holds_the_jobs_and_restores(): void
    {
        $this->artisan('backups:create --label=scheduled --keep=14')->assertSuccessful();
        $backups = app(BackupService::class);
        $name = $backups->list()[0]['name'];
        $path = $backups->path($name);
        $tables = $backups->manifest($path)['tables'];

        $this->assertSame(1, $tables['jobs'], 'Jobs are Mkreativity’s own, not the queue');
        foreach (['queue_jobs', 'personal_access_tokens', 'sessions'] as $table) {
            $this->assertArrayNotHasKey($table, $tables);
        }
        $this->assertSame('0600', substr(sprintf('%o', fileperms($path)), -4), 'Only the app’s own account reads it');

        $result = $backups->verify($name);
        $this->assertTrue($result['ok'], (string) $result['error']);

        Job::query()->update(['name' => 'Changed by mistake']);
        $backups->restore($name, safetyBackup: false);
        $this->assertSame('Coastal Linen', Job::first()->name);
    }

    public function test_it_is_made_every_night_after_the_clean_up(): void
    {
        $event = collect(app(Schedule::class)->events())->first(fn ($e) => str_contains((string) $e->command, 'backups:create'));

        $this->assertNotNull($event);
        $this->assertSame(['30 3 * * *', 'Africa/Nairobi'], [$event->expression, (string) $event->timezone]);
        $this->assertStringContainsString('--keep=14', $event->command);
    }

    public function test_the_health_page_is_for_superadmins_and_says_when_the_backup_was_made(): void
    {
        $this->getJson('/api/admin/health')->assertForbidden();

        $admin = User::create(['name' => 'Admin', 'email' => 'admin@example.com', 'password' => 'secret-password']);
        $admin->forceFill(['email_verified_at' => now(), 'is_superadmin' => true])->save();
        $this->actingAs($admin, 'sanctum');

        $this->getJson('/api/admin/health')->assertOk()
            ->assertJsonPath('data.checks.database.status', 'ok')
            ->assertJsonPath('data.checks.backups.status', 'warning')
            ->assertJsonStructure(['data' => ['checks' => ['scheduler' => ['message']]]]);

        $this->artisan('backups:create --label=scheduled')->assertSuccessful();
        $this->getJson('/api/admin/health')->assertJsonPath('data.checks.backups.status', 'ok');
    }

    public function test_signed_out_people_never_see_the_health_page(): void
    {
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/admin/health')->assertUnauthorized();
    }

    public function test_a_browser_error_is_kept_without_names_emails_or_links(): void
    {
        $this->app['auth']->forgetGuards();
        $channel = Mockery::mock();
        $channel->shouldReceive('warning')->once()->withArgs(fn ($message, $context) => $context['page'] === '/jobs'
            && ! preg_match('/secret|achieng/', $message.json_encode($context)));
        Log::shouldReceive('channel')->with('okjt_client')->andReturn($channel);

        $this->postJson('/api/client-errors', [
            'message' => 'No one called achieng@example.com at https://mkreativity.test/x?token=secret',
            'page' => 'https://mkreativity.test/jobs?token=secret',
        ])->assertNoContent();
    }

    public function test_nothing_is_kept_from_a_private_link(): void
    {
        Log::shouldReceive('channel')->never();

        foreach (['/j/a-secret-token', '/j/a-secret-token/sign', '/verify-email/1/hash', '/accept-invite?token=x'] as $page) {
            $this->postJson('/api/client-errors', ['message' => 'boom', 'page' => "https://mkreativity.test{$page}"])->assertNoContent();
        }
    }
}
