<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\MindMap;
use App\Models\Node;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class MindMapSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function (): void {
            $map = MindMap::factory()->create(['title' => 'NexusMap demo']);
            Node::factory()->count(3)->for($map)->sequence(
                ['title' => 'Ideas', 'x' => -240, 'y' => 120, 'sort_order' => 0],
                ['title' => 'Research', 'x' => 0, 'y' => 240, 'sort_order' => 1],
                ['title' => 'Next steps', 'x' => 240, 'y' => 120, 'sort_order' => 2],
            )->create();
        });
    }
}
