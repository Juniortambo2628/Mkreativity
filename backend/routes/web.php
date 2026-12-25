<?php

use Illuminate\Support\Facades\Route;
use Okjt\Kit\Site\PageTags;

// Every page search engines may show, from the app's own list (frontend/src/seo.js).
Route::get('/sitemap.xml', [PageTags::class, 'sitemap']);

// The React app (built into public/ when deployed) answers every page, the home
// page too (public/.htaccess). no-cache: browsers check for a newer build.
Route::get('/{any?}', function () {
    $index = public_path('index.html');

    // With the page's own title and link preview in it: WhatsApp and the others don't run the app.
    return file_exists($index)
        ? response(PageTags::apply(file_get_contents($index), request()->path()), 200, ['Cache-Control' => 'no-cache'])
        : response('Run the frontend: cd frontend && npm run dev', 200);
})->where('any', '^(?!api|up|storage|assets).*$');

// Where Laravel sends people it can't authenticate (the API answers 401 instead).
Route::get('/login', fn () => response()->json(['message' => 'Unauthenticated.'], 401))->name('login');
