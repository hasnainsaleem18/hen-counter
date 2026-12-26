<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sheds', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('user_id')->index()->constrained()->cascadeOnDelete();
            $table->string('name', 100);
            $table->bigInteger('rev')->default(0);
            $table->timestamps();
        });

        DB::statement("ALTER TABLE sheds
            ADD CONSTRAINT sheds_name_is_not_empty CHECK (btrim(name) <> ''),
            ADD CONSTRAINT sheds_rev_is_not_negative CHECK (rev >= 0)");
    }

    public function down(): void
    {
        Schema::dropIfExists('sheds');
    }
};
