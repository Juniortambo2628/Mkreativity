<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Used and stale signing codes go after a day. The server's scheduler (cron
// running schedule:run) comes with the renewal reminders (PR 6).
Illuminate\Support\Facades\Schedule::command('model:prune', ['--model' => [App\Models\SigningCode::class]])->daily();
