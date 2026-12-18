<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The release fields, for data protection. The brief says what the work is
 * for (its purpose) and whether the brand asks for AI copies (off unless
 * switched on); the places and the period are its usage (platforms,
 * countries and dates). Each person says what is recorded of them (photos,
 * video, voice, their name). When AI copies are asked for, each signer
 * ticks yes or leaves it at no, and their answer is kept with their
 * signature (null where they weren't asked).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('job_briefs', function (Blueprint $table) {
            $table->string('purpose', 500)->nullable()->after('brief');
            $table->boolean('ai_copies_asked')->default(false)->after('purpose');
        });
        Schema::table('job_people', function (Blueprint $table) {
            $table->json('media')->nullable()->after('pay_by');
        });
        Schema::table('signatures', function (Blueprint $table) {
            $table->boolean('ai_copies')->nullable()->after('device');
        });
    }

    public function down(): void
    {
        Schema::table('signatures', fn (Blueprint $table) => $table->dropColumn('ai_copies'));
        Schema::table('job_people', fn (Blueprint $table) => $table->dropColumn('media'));
        Schema::table('job_briefs', fn (Blueprint $table) => $table->dropColumn(['purpose', 'ai_copies_asked']));
    }
};
