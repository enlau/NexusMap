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
        Schema::create('nodes', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('mind_map_id')->constrained('mind_maps')->cascadeOnDelete();
            $table->uuid('parent_id')->nullable();
            $table->string('title', 255);
            $table->text('content')->nullable();
            $table->decimal('x', 12, 3)->default(0);
            $table->decimal('y', 12, 3)->default(0);
            $table->integer('sort_order')->default(0);
            $table->jsonb('style')->default(DB::raw("'{}'::jsonb"));
            $table->timestamps();

            $table->unique(['mind_map_id', 'id'], 'nodes_map_id_id_unique');
            $table->foreign(['mind_map_id', 'parent_id'], 'nodes_parent_same_map_fk')
                ->references(['mind_map_id', 'id'])
                ->on('nodes')
                ->noActionOnDelete();
            $table->index(['mind_map_id', 'parent_id', 'sort_order', 'id'], 'nodes_children_order_idx');
        });

        DB::statement(<<<'SQL'
            ALTER TABLE nodes
                ADD CONSTRAINT nodes_not_self_parent CHECK (parent_id IS NULL OR parent_id <> id),
                ADD CONSTRAINT nodes_sort_order_nonnegative CHECK (sort_order >= 0),
                ADD CONSTRAINT nodes_coordinate_bounds CHECK (
                    x BETWEEN -1000000 AND 1000000
                    AND y BETWEEN -1000000 AND 1000000
                ),
                ADD CONSTRAINT nodes_style_object CHECK (jsonb_typeof(style) = 'object')
            SQL);
        DB::statement('CREATE UNIQUE INDEX nodes_one_root_per_map ON nodes (mind_map_id) WHERE parent_id IS NULL');
    }

    public function down(): void
    {
        Schema::dropIfExists('nodes');
    }
};
