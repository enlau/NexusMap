<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\MindMap;
use App\Models\Node;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<MindMap> */
class MindMapFactory extends Factory
{
    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'title' => fake()->sentence(3),
            'description' => null,
            'revision' => 1,
        ];
    }

    public function configure(): static
    {
        return $this->afterCreating(function (MindMap $map): void {
            Node::factory()->for($map)->root()->create(['title' => $map->title]);
        });
    }
}
