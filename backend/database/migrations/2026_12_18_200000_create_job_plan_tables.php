<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A job's plan: the brief and usage (one per job), the call sheet, the people
 * on the job with their part and fee, and the job's shareable link.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('jobs', function (Blueprint $table) {
            $table->string('link_token', 64)->nullable()->unique()->after('status');
        });

        Schema::create('job_briefs', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('job_id')->unique();
            $table->string('kind', 80)->nullable();          // "Photo shoot", "TikTok launch"
            $table->date('shoot_on')->nullable();
            $table->string('location', 160)->nullable();
            $table->text('brief')->nullable();
            // Usage: where the work may run, and for how long.
            $table->json('platforms')->nullable();           // ["Instagram", "TikTok", "Website"]
            $table->json('countries')->nullable();           // ["Kenya"]
            $table->date('usage_starts_on')->nullable();
            $table->date('usage_ends_on')->nullable();
            $table->boolean('paid_promotion')->default(false);
            $table->boolean('exclusive')->default(false);
            $table->timestamps();
        });

        Schema::create('job_people', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('job_id')->index();
            $table->unsignedBigInteger('user_id')->nullable()->index(); // once they have an account
            $table->string('name', 120);
            $table->string('part', 20);                       // brand | agency | model | creator | crew
            $table->string('role', 80)->nullable();          // "Photographer", "Stylist"
            $table->string('email')->nullable();
            $table->string('phone', 32)->nullable();
            // Fees in whole Kenyan shillings: time on set and use of the work, always apart.
            $table->unsignedInteger('day_rate')->default(0);
            $table->unsignedInteger('usage_fee')->default(0);
            $table->timestamps();
        });

        Schema::create('call_sheet_items', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('job_id')->index();
            $table->dateTime('starts_at');
            $table->dateTime('ends_at')->nullable();
            $table->string('title', 160);
            $table->string('location', 160)->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('call_sheet_items');
        Schema::dropIfExists('job_people');
        Schema::dropIfExists('job_briefs');
        Schema::table('jobs', function (Blueprint $table) {
            $table->dropUnique(['link_token']);
            $table->dropColumn('link_token');
        });
    }
};
