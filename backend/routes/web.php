<?php

use Illuminate\Support\Facades\Route;

// The React app (built into public/ when deployed) answers every other page.
Route::get('/{any?}', function () {
    $index = public_path('index.html');

    return file_exists($index) ? response()->file($index) : response('Run the frontend: cd frontend && npm run dev', 200);
})->where('any', '^(?!api|up|storage|assets).*$');

// Where Laravel sends people it can't authenticate (the API answers 401 instead).
Route::get('/login', fn () => response()->json(['message' => 'Unauthenticated.'], 401))->name('login');
