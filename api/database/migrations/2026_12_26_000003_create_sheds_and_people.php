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
            $table->string('name', 100);
            $table->bigInteger('rev')->default(0);
            $table->timestamps();
        });

        DB::statement("ALTER TABLE sheds
            ADD CONSTRAINT sheds_name_is_not_empty CHECK (btrim(name) <> ''),
            ADD CONSTRAINT sheds_rev_is_not_negative CHECK (rev >= 0)");

        Schema::create('shed_user', function (Blueprint $table): void {
            $table->foreignUuid('shed_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('user_id')->index()->constrained()->cascadeOnDelete();
            $table->string('role', 10);
            $table->timestamps();
            $table->primary(['shed_id', 'user_id']);
        });

        DB::statement("ALTER TABLE shed_user
            ADD CONSTRAINT shed_user_role_is_known CHECK (role IN ('owner', 'editor', 'viewer'))");
        DB::statement("CREATE UNIQUE INDEX shed_user_has_one_owner ON shed_user (shed_id) WHERE role = 'owner'");

        Schema::create('invites', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('shed_id')->index()->constrained()->cascadeOnDelete();
            $table->foreignUuid('invited_by')->constrained('users')->cascadeOnDelete();
            $table->string('role', 10);
            $table->char('token_hash', 64)->unique();
            $table->timestamp('expires_at');
            $table->timestamp('used_at')->nullable();
            $table->timestamps();
        });

        DB::statement("ALTER TABLE invites
            ADD CONSTRAINT invites_role_is_known CHECK (role IN ('editor', 'viewer'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('invites');
        Schema::dropIfExists('shed_user');
        Schema::dropIfExists('sheds');
    }
};
