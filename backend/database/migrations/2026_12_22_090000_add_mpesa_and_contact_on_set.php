<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Two things for the shoot day. Each person's M-Pesa number, which they
 * enter themselves so the brand can pay them directly (encrypted; seen only
 * by them and by those who may see the job's fees). And the job's contact on
 * set: someone on the job, with their phone, for everyone on the job to call.
 * Mkreativity never holds money: the number is only passed to the brand.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('job_people', function (Blueprint $table) {
            $table->text('mpesa_number')->nullable()->after('media');
        });
        Schema::table('job_briefs', function (Blueprint $table) {
            $table->foreignId('on_set_contact_id')->nullable()->after('ai_copies_asked')->constrained('job_people')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('job_briefs', function (Blueprint $table) {
            $table->dropConstrainedForeignId('on_set_contact_id');
        });
        Schema::table('job_people', fn (Blueprint $table) => $table->dropColumn('mpesa_number'));
    }
};
