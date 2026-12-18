<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Signing a job's licence. A version freezes the plan (the work, the usage,
 * the people and their fees, the wording) and is never changed afterwards;
 * each signature keeps its proof record: who, when, the device and address
 * it came from, how they proved who they are, and the SHA-256 of exactly
 * what they were shown.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('licence_versions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('job_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('number');
            $table->json('terms');
            $table->char('terms_sha256', 64);
            $table->char('sha256', 64);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['job_id', 'number']);
        });

        Schema::create('signing_codes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('job_person_id')->constrained('job_people')->cascadeOnDelete();
            $table->foreignId('licence_version_id')->constrained()->cascadeOnDelete();
            $table->string('code_hash');
            $table->timestamp('expires_at');
            $table->timestamp('used_at')->nullable();
            $table->string('requested_ip', 45)->nullable();
            $table->timestamps();
        });

        Schema::create('signatures', function (Blueprint $table) {
            $table->id();
            $table->foreignId('job_id')->constrained()->cascadeOnDelete();
            $table->foreignId('licence_version_id')->constrained()->cascadeOnDelete();
            // Kept when the person is later taken off the job: the proof stays.
            $table->foreignId('job_person_id')->nullable()->constrained('job_people')->nullOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('name');
            $table->string('part', 20);
            $table->string('email');
            $table->longText('document');
            $table->char('document_sha256', 64);
            $table->string('method', 40);
            $table->string('method_detail')->nullable();
            $table->timestamp('verified_at');
            $table->timestamp('signed_at');
            $table->string('ip', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->string('device')->nullable();
            $table->timestamps();
            $table->unique(['licence_version_id', 'job_person_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('signatures');
        Schema::dropIfExists('signing_codes');
        Schema::dropIfExists('licence_versions');
    }
};
