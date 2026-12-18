<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The extras in the work: each track, place or artwork, marked clear, ask or
 * replace. "Clear" needs proof (a file, a link or both), and the licence
 * records who on the job chose the extra and who cleared it.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('job_extras', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('job_id')->index();
            $table->string('kind', 10);                       // music | place | artwork
            $table->string('name', 120);
            $table->string('detail', 500)->nullable();        // whose it is, where it shows
            $table->foreignId('chosen_by_person_id')->nullable()->constrained('job_people')->nullOnDelete();
            $table->string('status', 10)->default('ask');     // clear | ask | replace
            // The proof. Files are kept on the private disk and never deleted:
            // an older licence version may name them by their fingerprint.
            $table->string('proof_path')->nullable();
            $table->string('proof_name', 160)->nullable();
            $table->string('proof_mime', 60)->nullable();
            $table->unsignedInteger('proof_size')->nullable();
            $table->char('proof_sha256', 64)->nullable();
            $table->string('proof_link', 300)->nullable();
            $table->string('proof_note', 500)->nullable();
            $table->foreignId('cleared_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('cleared_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('job_extras');
    }
};
