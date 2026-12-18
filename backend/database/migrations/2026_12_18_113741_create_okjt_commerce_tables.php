<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Commerce (Okjt\Kit\Commerce): quotes and their lines, price presets, invoices, and the
 * running numbers for each. Money is stored in cents, with the tax rate used
 * saved on every line, so a later rate change never alters a sent document.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('okjt_commerce_sequences', function (Blueprint $table) {
            $table->id();
            $table->string('key', 40);
            $table->unsignedSmallInteger('year');
            $table->unsignedInteger('last')->default(0);
            $table->timestamps();
            $table->unique(['key', 'year']);
        });

        Schema::create('okjt_commerce_quotes', function (Blueprint $table) {
            $table->id();
            $table->string('number', 40)->nullable()->unique();
            $table->nullableMorphs('source'); // what the quote answers, e.g. a quote request
            $table->string('status', 20)->default('draft')->index();
            $table->string('customer_name');
            $table->string('customer_phone', 20)->nullable();
            $table->string('customer_email')->nullable();
            $table->string('customer_organisation')->nullable();
            $table->string('customer_kra_pin', 20)->nullable();
            $table->string('location')->nullable();
            $table->boolean('include_tax')->default(false);
            $table->char('currency', 3)->default('KES');
            $table->unsignedBigInteger('subtotal')->default(0);
            $table->unsignedBigInteger('tax_total')->default(0);
            $table->unsignedBigInteger('total')->default(0);
            $table->json('tax_breakdown')->nullable();
            $table->text('notes')->nullable();          // shown to the customer
            $table->text('internal_notes')->nullable(); // staff only
            $table->date('valid_until')->nullable();
            $table->string('pay_token', 64)->unique();
            $table->timestamp('sent_at')->nullable();
            $table->timestamp('viewed_at')->nullable();
            $table->timestamp('reminded_at')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->string('last_payment_error')->nullable();
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamps();
        });

        Schema::create('okjt_commerce_quote_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('quote_id')->constrained('okjt_commerce_quotes')->cascadeOnDelete();
            $table->nullableMorphs('sellable');
            $table->string('code', 40)->nullable();
            $table->string('description');
            $table->string('unit', 40)->nullable();
            $table->unsignedInteger('quantity')->default(1);
            $table->unsignedBigInteger('unit_price')->default(0); // cents
            $table->string('tax_class', 20)->default('standard');
            $table->unsignedSmallInteger('tax_rate')->nullable();  // basis points; null = exempt
            $table->unsignedBigInteger('line_subtotal')->default(0);
            $table->unsignedBigInteger('line_tax')->default(0);
            $table->unsignedBigInteger('line_total')->default(0);
            $table->unsignedInteger('sort')->default(0);
            $table->timestamps();
        });

        Schema::create('okjt_commerce_price_presets', function (Blueprint $table) {
            $table->id();
            $table->morphs('sellable');
            $table->string('label', 80);             // e.g. "1,000 or more"
            $table->string('unit', 40)->nullable();  // e.g. "each"
            $table->unsignedBigInteger('min_price'); // cents
            $table->unsignedBigInteger('max_price')->nullable(); // cents; a range when set
            $table->unsignedInteger('min_qty')->nullable();
            $table->unsignedInteger('sort')->default(0);
            $table->timestamps();
        });

        Schema::create('okjt_commerce_invoices', function (Blueprint $table) {
            $table->id();
            $table->string('number', 40)->unique();
            $table->foreignId('quote_id')->constrained('okjt_commerce_quotes')->restrictOnDelete();
            $table->unsignedBigInteger('mpesa_payment_id')->nullable()->unique();
            $table->string('customer_name');
            $table->string('customer_phone', 20)->nullable();
            $table->string('customer_email')->nullable();
            $table->string('customer_kra_pin', 20)->nullable();
            $table->char('currency', 3)->default('KES');
            $table->unsignedBigInteger('subtotal');
            $table->unsignedBigInteger('tax_total');
            $table->unsignedBigInteger('total');
            $table->unsignedBigInteger('amount_paid');
            $table->json('tax_breakdown')->nullable();
            $table->json('lines');                    // the quote's lines as issued
            $table->string('payment_method', 20)->default('mpesa');
            $table->string('payment_reference', 40)->nullable(); // M-Pesa receipt
            $table->timestamp('issued_at');
            $table->timestamp('emailed_at')->nullable();
            // KRA eTIMS (phase 3): not_required | pending | submitted | failed
            $table->string('etims_status', 20)->default('not_required');
            $table->string('etims_invoice_number', 60)->nullable();
            $table->string('etims_control_number', 120)->nullable();
            $table->text('etims_qr')->nullable();
            $table->json('etims_response')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('okjt_commerce_invoices');
        Schema::dropIfExists('okjt_commerce_price_presets');
        Schema::dropIfExists('okjt_commerce_quote_lines');
        Schema::dropIfExists('okjt_commerce_quotes');
        Schema::dropIfExists('okjt_commerce_sequences');
    }
};
