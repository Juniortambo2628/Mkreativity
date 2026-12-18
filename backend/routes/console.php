<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// The server's scheduler (deploy.yml: scheduler: true) runs these.
// Used and stale signing codes go after a day.
Illuminate\Support\Facades\Schedule::command('model:prune', ['--model' => [App\Models\SigningCode::class]])->daily();
// 30 days before a licence ends, both sides are reminded: each morning, Kenyan time.
Illuminate\Support\Facades\Schedule::command('licences:remind-renewals')->dailyAt('08:00')->timezone(config('app.local_timezone'))->withoutOverlapping();
