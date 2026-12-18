<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Every text (and later WhatsApp) message sent, failed or skipped, so a missed one can be traced. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('okjt_message_log', function (Blueprint $table) {
            $table->id();
            $table->string('channel', 20)->index();      // sms | whatsapp | email
            $table->string('recipient', 255);             // phone (digits) or email
            $table->string('event', 60)->nullable()->index();
            $table->nullableMorphs('subject');
            $table->text('body')->nullable();
            $table->string('status', 20)->index();        // sent | failed | skipped | logged
            $table->string('provider_message_id', 120)->nullable();
            $table->text('error')->nullable();
            $table->timestamps();
            $table->index('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('okjt_message_log');
    }
};
