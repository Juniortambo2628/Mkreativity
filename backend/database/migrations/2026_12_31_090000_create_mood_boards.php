<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * A job may have several mood boards, each on the job's link or kept to the
 * team. The one a job has now becomes its first, on the link as it is today;
 * nobody who has seen it is asked to look again.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('job_mood_boards', function (Blueprint $table) {
            $table->id();
            $table->foreignId('job_id')->constrained('jobs')->cascadeOnDelete();
            $table->string('name', 80);
            $table->timestamp('shared_at')->nullable(); // on the job's link since; null: the team's only
            $table->timestamps();
        });
        Schema::table('job_mood_items', function (Blueprint $table) {
            $table->foreignId('mood_board_id')->nullable()->after('job_id')->constrained('job_mood_boards')->cascadeOnDelete();
        });

        foreach (DB::table('job_mood_items')->selectRaw('job_id, min(created_at) as started')->groupBy('job_id')->get() as $job) {
            $board = DB::table('job_mood_boards')->insertGetId([
                'job_id' => $job->job_id, 'name' => 'The Look', 'shared_at' => $job->started ?? now(), 'created_at' => $job->started ?? now(), 'updated_at' => now(),
            ]);
            DB::table('job_mood_items')->where('job_id', $job->job_id)->update(['mood_board_id' => $board]);
        }
    }

    public function down(): void
    {
        Schema::table('job_mood_items', fn (Blueprint $table) => $table->dropConstrainedForeignId('mood_board_id'));
        Schema::dropIfExists('job_mood_boards');
    }
};
