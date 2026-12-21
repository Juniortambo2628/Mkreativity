<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Plans (config/plans.php): a job paid for on its own (pay as you go),
 * extra seats given to an account, and the account's own branding for its
 * links (Pro and Studio). The account's plan itself is the kit's
 * accounts.plan and plan_expires_at.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('jobs', function (Blueprint $table) {
            $table->string('paid_plan', 30)->nullable()->after('status');
        });
        Schema::table('accounts', function (Blueprint $table) {
            $table->unsignedSmallInteger('extra_seats')->default(0);
            $table->string('brand_name', 80)->nullable();
            $table->string('brand_logo')->nullable();
            $table->string('brand_accent', 7)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('jobs', fn (Blueprint $table) => $table->dropColumn('paid_plan'));
        Schema::table('accounts', fn (Blueprint $table) => $table->dropColumn(['extra_seats', 'brand_name', 'brand_logo', 'brand_accent']));
    }
};
