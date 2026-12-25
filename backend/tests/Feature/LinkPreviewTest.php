<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * What WhatsApp, Facebook, LinkedIn and search engines read: they don't run the
 * app, so each page's title and picture are in the HTML Laravel sends
 * (frontend/src/seo.js, written to seo.json by the app's build).
 */
class LinkPreviewTest extends TestCase
{
    use RefreshDatabase;

    private string $index;

    private ?string $saved = null;

    private string $tags;

    protected function setUp(): void
    {
        parent::setUp();
        $this->index = public_path('index.html');
        $this->saved = is_file($this->index) ? file_get_contents($this->index) : null;
        file_put_contents($this->index, '<!doctype html><html><head><title>Built</title></head><body><div id="root"></div></body></html>');
        $this->tags = tempnam(sys_get_temp_dir(), 'seo');
        file_put_contents($this->tags, json_encode([
            'origin' => 'https://mkreativity.okjtech.co.ke', 'siteName' => 'Mkreativity', 'defaultTitle' => 'Mkreativity', 'defaultDescription' => 'About Mkreativity.',
            'image' => ['src' => '/share.jpg', 'width' => 1200, 'height' => 630],
            'pages' => ['/models' => ['title' => 'For models | Mkreativity', 'description' => 'Its own words.']],
            'private' => ['/j/' => ['title' => 'A job on Mkreativity']],
        ]));
        config(['okjt.site.tags' => $this->tags]);
    }

    protected function tearDown(): void
    {
        $this->saved === null ? unlink($this->index) : file_put_contents($this->index, $this->saved);
        unlink($this->tags);
        parent::tearDown();
    }

    public function test_a_page_is_shared_with_its_own_words_and_picture(): void
    {
        $this->get('/models')->assertOk()
            ->assertSee('<title>For models | Mkreativity</title>', false)
            ->assertSee('<meta property="og:image" content="https://mkreativity.okjtech.co.ke/share.jpg" />', false)
            ->assertSee('<link rel="canonical" href="https://mkreativity.okjtech.co.ke/models" />', false)
            ->assertDontSee('noindex');
    }

    public function test_a_private_link_gives_nothing_away(): void
    {
        $this->get('/j/secret-token')->assertOk()
            ->assertSee('<title>A job on Mkreativity</title>', false)
            ->assertSee('noindex, nofollow', false)
            ->assertDontSee('secret-token');
    }

    public function test_the_sitemap_lists_the_public_pages_only(): void
    {
        $this->get('/sitemap.xml')->assertOk()
            ->assertHeader('Content-Type', 'application/xml; charset=UTF-8')
            ->assertSee('<loc>https://mkreativity.okjtech.co.ke/models</loc>', false)
            ->assertDontSee('/j/');
    }
}
