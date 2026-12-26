<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The default means that the version before this one keeps working, because it does not know the column.
        Schema::table('sheds', function (Blueprint $table): void {
            $table->jsonb('restores')->default('[]');
        });
    }

    public function down(): void
    {
        Schema::dropColumns('sheds', 'restores');
    }
};
