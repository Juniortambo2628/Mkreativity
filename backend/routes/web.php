<?php

use Illuminate\Support\Facades\Route;

// The React app (built into public/ when deployed) answers every page, the home
// page too (public/.htaccess). no-cache: browsers check for a newer build.
Route::get('/{any?}', function () {
    $index = public_path('index.html');

    return file_exists($index) ? response()->file($index, ['Cache-Control' => 'no-cache']) : response('Run the frontend: cd frontend && npm run dev', 200);
})->where('any', '^(?!api|up|storage|assets).*$');

// Where Laravel sends people it can't authenticate (the API answers 401 instead).
Route::get('/login', fn () => response()->json(['message' => 'Unauthenticated.'], 401))->name('login');
