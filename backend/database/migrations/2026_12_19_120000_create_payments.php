<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * When each person is paid, and the record of payments the brand made to
 * them directly. Mkreativity never holds or moves money: these are notes of
 * what happened elsewhere (M-Pesa, a bank, cash).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('job_people', function (Blueprint $table) {
            $table->date('pay_by')->nullable()->after('usage_fee');
            // Withholding tax the brand deducts, in whole percent (0 when none).
            $table->unsignedTinyInteger('tax_percent')->default(0)->after('usage_fee');
        });

        Schema::create('job_payments', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('job_id')->index();
            $table->foreignId('job_person_id')->constrained('job_people')->cascadeOnDelete();
            $table->unsignedInteger('amount');               // whole Kenyan shillings
            $table->date('paid_on');
            $table->string('method', 20);                    // mpesa | bank | cash | cheque | other
            $table->string('reference', 60)->nullable();     // an M-Pesa code, a bank reference
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('job_payments');
        Schema::table('job_people', function (Blueprint $table) {
            $table->dropColumn(['pay_by', 'tax_percent']);
        });
    }
};
