<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Renewals: the fee agreed for renewing the work (a percentage of each
 * person's usage fee), and a note of each reminder sent, so everyone is
 * reminded once for each end date.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('job_briefs', function (Blueprint $table) {
            $table->unsignedSmallInteger('renewal_percent')->nullable()->after('exclusive');
        });

        Schema::create('renewal_reminders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('job_id')->constrained()->cascadeOnDelete();
            $table->foreignId('licence_version_id')->nullable()->constrained()->nullOnDelete();
            $table->date('ends_on');
            $table->unsignedInteger('emails')->default(0);
            $table->timestamp('sent_at');
            $table->timestamps();
            $table->unique(['job_id', 'ends_on']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('renewal_reminders');
        Schema::table('job_briefs', function (Blueprint $table) {
            $table->dropColumn('renewal_percent');
        });
    }
};
