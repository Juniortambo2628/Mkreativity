<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * The mood board becomes a board to arrange: as well as photos and links it
 * holds notes, colour palettes, headings and sections, each with its place
 * and size (App\Support\MoodLayout), and the team's comments and likes.
 * What's on a board already keeps its order, laid out in rows of four.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('job_mood_items', function (Blueprint $table) {
            $table->string('kind', 12)->default('photo'); // photo, link, note, palette, heading, section
            $table->text('body')->nullable(); // a note's words
            $table->json('colours')->nullable(); // a palette's: [{ hex, name }]
            $table->string('tone', 12)->nullable(); // a note's or section's colour
            $table->unsignedInteger('x')->default(0);
            $table->unsignedInteger('y')->default(0);
            $table->unsignedInteger('w')->default(360);
            $table->unsignedInteger('h')->default(450);
            $table->integer('z')->default(0);
        });

        DB::table('job_mood_items')->whereNull('photo_path')->update(['kind' => 'link']);
        foreach (DB::table('job_mood_items')->orderBy('id')->get(['id', 'job_id'])->groupBy('job_id') as $items) {
            foreach ($items->values() as $n => $item) {
                DB::table('job_mood_items')->where('id', $item->id)->update(['x' => 20 + ($n % 4) * 400, 'y' => 20 + intdiv($n, 4) * 490, 'z' => $n]);
            }
        }

        Schema::create('job_mood_comments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('job_id')->constrained('jobs')->cascadeOnDelete();
            $table->foreignId('mood_item_id')->constrained('job_mood_items')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('body', 500);
            $table->timestamps();
        });

        Schema::create('job_mood_likes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('mood_item_id')->constrained('job_mood_items')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->unique(['mood_item_id', 'user_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('job_mood_likes');
        Schema::dropIfExists('job_mood_comments');
        Schema::table('job_mood_items', fn (Blueprint $table) => $table->dropColumn(['kind', 'body', 'colours', 'tone', 'x', 'y', 'w', 'h', 'z']));
    }
};
