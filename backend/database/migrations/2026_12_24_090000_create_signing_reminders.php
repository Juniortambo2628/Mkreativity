<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Reminders to sign: who on a version was emailed the job's link, and when (at most once a day each). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('signing_reminders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('job_id')->constrained('jobs')->cascadeOnDelete();
            $table->foreignId('licence_version_id')->constrained('licence_versions')->cascadeOnDelete();
            $table->foreignId('job_person_id')->constrained('job_people')->cascadeOnDelete();
            $table->foreignId('sent_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('sent_at');
            $table->index(['licence_version_id', 'job_person_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('signing_reminders');
    }
};
