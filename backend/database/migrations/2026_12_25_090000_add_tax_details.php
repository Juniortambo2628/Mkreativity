<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * What a tax return needs from the earnings statement: your own KRA PIN
 * (yours to enter, kept encrypted), the brand's KRA PIN (the owner enters it
 * on the brief) and the withholding certificate number of each payment.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', fn (Blueprint $table) => $table->text('kra_pin')->nullable());
        Schema::table('job_briefs', fn (Blueprint $table) => $table->string('brand_kra_pin', 11)->nullable());
        Schema::table('job_payments', fn (Blueprint $table) => $table->string('wht_certificate', 40)->nullable()->after('reference'));
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('kra_pin'));
        Schema::table('job_briefs', fn (Blueprint $table) => $table->dropColumn('brand_kra_pin'));
        Schema::table('job_payments', fn (Blueprint $table) => $table->dropColumn('wht_certificate'));
    }
};
