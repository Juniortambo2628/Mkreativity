<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/** Every page and API answer carries the kit's security headers. */
class SecurityHeadersTest extends TestCase
{
    use RefreshDatabase;

    #[DataProvider('addresses')]
    public function test_it_carries_the_headers(string $path): void
    {
        $response = $this->get($path);

        $response->assertHeader('X-Frame-Options', 'SAMEORIGIN');
        $response->assertHeader('X-Content-Type-Options', 'nosniff');
        $response->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
        $this->assertStringContainsString("default-src 'self'", $response->headers->get('Content-Security-Policy'));
        $this->assertStringContainsString('max-age=31536000', $response->headers->get('Strict-Transport-Security'));
    }

    /** @return array<string, array{string}> */
    public static function addresses(): array
    {
        return [
            'the home page' => ['/'],
            'another page' => ['/how-it-works'],
            'the API' => ['/api/user'],
        ];
    }

    /**
     * Without this line the web server sends the app's index.html for "/"
     * itself, and the home page goes out with no security headers.
     */
    public function test_the_web_server_hands_the_home_page_to_laravel(): void
    {
        $this->assertMatchesRegularExpression('/^DirectoryIndex index\.php$/m', file_get_contents(public_path('.htaccess')));
    }
}
