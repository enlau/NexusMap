<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\MindMap;
use App\Models\Node;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Node> */
class NodeFactory extends Factory
{
    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'mind_map_id' => MindMap::factory(),
            'parent_id' => fn (array $attributes): string => MindMap::query()
                ->findOrFail($attributes['mind_map_id'])->root()->firstOrFail()->id,
            'title' => fake()->sentence(3),
            'content' => null,
            'x' => 0,
            'y' => 0,
            'sort_order' => 0,
            'style' => (object) [],
        ];
    }

    public function root(): static
    {
        return $this->state(fn (array $attributes): array => ['parent_id' => null]);
    }
}
