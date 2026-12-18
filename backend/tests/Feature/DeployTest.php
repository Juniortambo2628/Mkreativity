<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

/**
 * What the deploy relies on: deploy-kit checks /up, copies the React app's
 * build into public/ (index.html), and runs the seeder on every deploy.
 */
class DeployTest extends TestCase
{
    use RefreshDatabase;

    private string $index;

    private ?string $saved = null;

    protected function setUp(): void
    {
        parent::setUp();
        $this->index = public_path('index.html');
        $this->saved = File::exists($this->index) ? File::get($this->index) : null;
        File::put($this->index, '<!doctype html><title>Mkreativity app</title>');
    }

    protected function tearDown(): void
    {
        $this->saved === null ? File::delete($this->index) : File::put($this->index, $this->saved);
        parent::tearDown();
    }

    public function test_the_health_check_answers(): void
    {
        $this->get('/up')->assertOk();
    }

    public function test_the_app_answers_its_own_pages(): void
    {
        foreach (['/', '/verify', '/demo/sign', '/advocates', '/check', '/j/a-job-link', '/j/a-job-link/sign', '/dashboard/people', '/dashboard/signing', '/dashboard/payments', '/app/jobs/coastal-linen', '/sign'] as $page) {
            $response = $this->get($page)->assertOk();
            $this->assertStringContainsString('Mkreativity app', $response->streamedContent() ?: file_get_contents($response->baseResponse->getFile()->getPathname()), $page);
        }
    }

    public function test_the_api_is_never_answered_with_the_app(): void
    {
        $this->getJson('/api/does-not-exist')->assertNotFound();
        $this->getJson('/api/user')->assertUnauthorized();
    }

    public function test_pages_carry_the_kits_security_headers(): void
    {
        $response = $this->get('/up');
        $response->assertHeader('X-Content-Type-Options', 'nosniff');
        $response->assertHeader('X-Frame-Options', 'SAMEORIGIN');
        $this->assertStringContainsString("default-src 'self'", $response->headers->get('Content-Security-Policy'));
        $this->getJson('/api/user')->assertHeader('X-Content-Type-Options', 'nosniff');
    }

    public function test_the_seeder_can_run_on_every_deploy(): void
    {
        config(['admin.email' => 'admin@example.test', 'admin.password' => 'first-password']);
        $this->seed(DatabaseSeeder::class);
        $admin = User::where('email', 'admin@example.test')->sole();
        $this->assertTrue((bool) $admin->is_superadmin);

        // The admin changes their password; the next deploy seeds again.
        $admin->forceFill(['password' => 'their-own-password'])->save();
        $this->seed(DatabaseSeeder::class);

        $this->assertSame(1, User::where('email', 'admin@example.test')->count());
        $this->assertTrue(Hash::check('their-own-password', $admin->fresh()->password));
    }
}
