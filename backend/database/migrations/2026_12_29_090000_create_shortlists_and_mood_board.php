<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Before the shoot: shortlists (the places and people being considered, each
 * an option until someone on the job chooses or drops it, with who and when)
 * and the mood board (photos and links), which people on the job mark as seen.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('job_options', function (Blueprint $table) {
            $table->id();
            $table->foreignId('job_id')->constrained('jobs')->cascadeOnDelete();
            $table->string('kind', 20); // location, talent
            $table->string('name', 120);
            $table->string('part', 20)->nullable(); // talent: model, creator, crew
            $table->string('detail', 500)->nullable();
            $table->string('link', 300)->nullable();
            $table->string('photo_path')->nullable();
            $table->string('photo_mime', 60)->nullable();
            $table->string('status', 20)->default('option'); // option, chosen, dropped
            $table->string('decision_note', 300)->nullable();
            $table->foreignId('added_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('decided_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('decided_at')->nullable();
            $table->timestamp('used_at')->nullable();
            $table->timestamps();
            $table->index(['job_id', 'kind']);
        });

        Schema::create('job_mood_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('job_id')->constrained('jobs')->cascadeOnDelete();
            $table->string('caption', 200)->nullable();
            $table->string('link', 300)->nullable();
            $table->string('photo_path')->nullable();
            $table->string('photo_mime', 60)->nullable();
            $table->foreignId('added_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index('job_id');
        });

        Schema::create('job_mood_seen', function (Blueprint $table) {
            $table->id();
            $table->foreignId('job_id')->constrained('jobs')->cascadeOnDelete();
            $table->foreignId('job_person_id')->constrained('job_people')->cascadeOnDelete();
            $table->timestamp('seen_at');
            $table->unique('job_person_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('job_mood_seen');
        Schema::dropIfExists('job_mood_items');
        Schema::dropIfExists('job_options');
    }
};
