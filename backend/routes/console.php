<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// The server's scheduler (deploy.yml: scheduler: true) runs these.
// What is past its time is deleted each night (config/okjt.php privacy.retention):
// people's details on licences that ended seven years ago, old messages,
// history and codes. Requests to delete someone's details still need a person.
Illuminate\Support\Facades\Schedule::command('okjt:retention')->dailyAt('03:00')->timezone(config('app.local_timezone'))->withoutOverlapping();
// Every table, once a night after the clean-up, in storage/app/backups; the
// newest 14 are kept. Someone deleted at their request is gone from them too
// within 14 days. Check one with `backups:verify`.
Illuminate\Support\Facades\Schedule::command('backups:create --label=scheduled --keep=14')->dailyAt('03:30')->timezone(config('app.local_timezone'))->withoutOverlapping();
// 30 days before a licence ends, both sides are reminded: each morning, Kenyan time.
Illuminate\Support\Facades\Schedule::command('licences:remind-renewals')->dailyAt('08:00')->timezone(config('app.local_timezone'))->withoutOverlapping();
// Pay-by reminders: three days before someone's pay-by date, and once it has passed.
Illuminate\Support\Facades\Schedule::command('payments:remind')->dailyAt('08:10')->timezone(config('app.local_timezone'))->withoutOverlapping();
