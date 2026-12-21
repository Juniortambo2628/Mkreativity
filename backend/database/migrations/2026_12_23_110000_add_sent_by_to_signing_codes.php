<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** How a signing code went: by email (as before) or by text. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('signing_codes', function (Blueprint $table) {
            $table->string('sent_by', 10)->default('email')->after('code_hash');
        });
    }

    public function down(): void
    {
        Schema::table('signing_codes', function (Blueprint $table) {
            $table->dropColumn('sent_by');
        });
    }
};
