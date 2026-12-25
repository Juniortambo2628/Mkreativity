<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Reminders on WhatsApp: your own number (yours to enter, kept encrypted)
 * and when you said yes to being reminded on it.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->text('whatsapp_number')->nullable();
            $table->timestamp('whatsapp_agreed_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn(['whatsapp_number', 'whatsapp_agreed_at']));
    }
};
