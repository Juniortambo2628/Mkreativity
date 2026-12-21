<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Renewing a licence in one step: each renewal adds the person's renewal fee
 * (a percent of their day rate and usage fee) to what the brand owes them.
 * Kept apart from the usage fee, so the next renewal is a percent of the
 * same original fee, never of an earlier renewal.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('job_people', function (Blueprint $table) {
            $table->unsignedInteger('renewal_fees')->default(0)->after('usage_fee');
        });
    }

    public function down(): void
    {
        Schema::table('job_people', fn (Blueprint $table) => $table->dropColumn('renewal_fees'));
    }
};
