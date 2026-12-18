<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The release fields, for data protection. The brief says what the work is
 * for (its purpose); the places and the period are its usage (platforms,
 * countries and dates). Each person says what is recorded of them (photos,
 * video, voice, their name) and whether AI copies of them may be made: off
 * unless the owner records a yes.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('job_briefs', function (Blueprint $table) {
            $table->string('purpose', 500)->nullable()->after('brief');
        });
        Schema::table('job_people', function (Blueprint $table) {
            $table->json('media')->nullable()->after('pay_by');
            $table->boolean('ai_copies')->default(false)->after('media');
        });
    }

    public function down(): void
    {
        Schema::table('job_people', fn (Blueprint $table) => $table->dropColumn(['media', 'ai_copies']));
        Schema::table('job_briefs', fn (Blueprint $table) => $table->dropColumn('purpose'));
    }
};
