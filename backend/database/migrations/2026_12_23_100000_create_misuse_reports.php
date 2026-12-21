<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Reports of work running where its licence doesn't allow it, sent from the licence check (/verify). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('misuse_reports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('job_id')->constrained('jobs')->cascadeOnDelete();
            $table->foreignId('licence_version_id')->constrained('licence_versions')->cascadeOnDelete();
            $table->string('where', 300);
            $table->text('note')->nullable();
            $table->string('email')->nullable();
            $table->timestamps();
            $table->index('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('misuse_reports');
    }
};
