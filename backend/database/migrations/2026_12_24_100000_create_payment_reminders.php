<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Pay-by reminders sent (payments:remind): once per person, pay-by date and stage (soon, overdue). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('payment_reminders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('job_id')->constrained('jobs')->cascadeOnDelete();
            $table->foreignId('job_person_id')->constrained('job_people')->cascadeOnDelete();
            $table->date('pay_by');
            $table->string('stage', 10);
            $table->timestamp('sent_at');
            $table->unique(['job_person_id', 'pay_by', 'stage']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_reminders');
    }
};
