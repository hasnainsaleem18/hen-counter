<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('records', function (Blueprint $table): void {
            $table->foreignUuid('shed_id')->constrained()->cascadeOnDelete();
            // Made on the phone, so it is only unique within a shed.
            $table->uuid('id');
            $table->string('kind', 10);
            $table->integer('n');
            $table->integer('by_hand');
            $table->date('day');
            $table->bigInteger('at');
            $table->boolean('deleted');
            $table->bigInteger('rev');
            $table->primary(['shed_id', 'id']);
            $table->unique(['shed_id', 'rev']);
        });

        DB::statement("ALTER TABLE records
            ADD CONSTRAINT records_n_fits_kind CHECK (CASE kind
                WHEN 'count' THEN n BETWEEN 0 AND 100000
                WHEN 'eggs' THEN n BETWEEN -100000 AND 100000
                ELSE false END),
            ADD CONSTRAINT records_by_hand_fits_count CHECK (
                by_hand >= 0 AND by_hand <= CASE kind WHEN 'count' THEN n ELSE 0 END),
            ADD CONSTRAINT records_at_is_not_negative CHECK (at >= 0),
            ADD CONSTRAINT records_rev_is_positive CHECK (rev > 0)");

        // Only remembers which changes arrived, so that sending one again does nothing.
        Schema::create('changes', function (Blueprint $table): void {
            $table->foreignUuid('shed_id')->constrained()->cascadeOnDelete();
            $table->uuid('id');
            $table->bigInteger('rev');
            $table->primary(['shed_id', 'id']);
            $table->unique(['shed_id', 'rev']);
        });

        DB::statement('ALTER TABLE changes ADD CONSTRAINT changes_rev_is_positive CHECK (rev > 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('changes');
        Schema::dropIfExists('records');
    }
};
