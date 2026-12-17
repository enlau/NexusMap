<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::connection()->getDriverName() !== 'pgsql') {
            throw new RuntimeException('NexusMap requires PostgreSQL for its tree constraints and indexes.');
        }

        Schema::create('mind_maps', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained('users')->restrictOnDelete();
            $table->string('title', 255);
            $table->text('description')->nullable();
            $table->bigInteger('revision')->default(1);
            $table->timestamps();
        });

        DB::statement('ALTER TABLE mind_maps ADD CONSTRAINT mind_maps_revision_positive CHECK (revision > 0)');
        DB::statement('CREATE INDEX mind_maps_owner_updated_idx ON mind_maps (user_id, updated_at DESC, id DESC)');
    }

    public function down(): void
    {
        Schema::dropIfExists('mind_maps');
    }
};
