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
            $table->foreignUuid('user_id')->nullable()->constrained()->nullOnDelete();
            $table->bigInteger('rev');
            $table->primary(['shed_id', 'id']);
            $table->unique(['shed_id', 'rev']);
        });

        DB::statement("ALTER TABLE records
            ADD CONSTRAINT records_n_fits_kind CHECK (CASE kind
                WHEN 'start' THEN n BETWEEN 0 AND 100000
                WHEN 'count' THEN n BETWEEN 0 AND 100000
                WHEN 'new' THEN n BETWEEN 1 AND 100000
                WHEN 'died' THEN n BETWEEN 1 AND 100000
                WHEN 'found' THEN n BETWEEN 1 AND 100000
                WHEN 'eggs' THEN n BETWEEN -100000 AND 100000
                ELSE false END),
            ADD CONSTRAINT records_by_hand_fits_count CHECK (
                by_hand >= 0 AND by_hand <= CASE kind WHEN 'count' THEN n ELSE 0 END),
            ADD CONSTRAINT records_at_is_not_negative CHECK (at >= 0),
            ADD CONSTRAINT records_rev_is_positive CHECK (rev > 0)");

        Schema::create('changes', function (Blueprint $table): void {
            $table->foreignUuid('shed_id')->constrained()->cascadeOnDelete();
            $table->uuid('id');
            $table->uuid('record_id');
            $table->string('action', 10);
            $table->jsonb('before')->nullable();
            $table->jsonb('after')->nullable();
            $table->uuid('undoes')->nullable();
            $table->foreignUuid('user_id')->nullable()->constrained()->nullOnDelete();
            $table->bigInteger('at');
            $table->bigInteger('rev');
            $table->primary(['shed_id', 'id']);
            $table->unique(['shed_id', 'rev']);
            $table->foreign(['shed_id', 'record_id'])->references(['shed_id', 'id'])->on('records')->cascadeOnDelete();
        });

        DB::statement("ALTER TABLE changes
            ADD CONSTRAINT changes_action_fits_before_and_after CHECK (CASE action
                WHEN 'add' THEN before IS NULL AND after IS NOT NULL
                WHEN 'edit' THEN before IS NOT NULL AND after IS NOT NULL
                WHEN 'delete' THEN before IS NOT NULL AND after IS NULL
                ELSE false END),
            ADD CONSTRAINT changes_at_is_not_negative CHECK (at >= 0),
            ADD CONSTRAINT changes_rev_is_positive CHECK (rev > 0)");
    }

    public function down(): void
    {
        Schema::dropIfExists('changes');
        Schema::dropIfExists('records');
    }
};
