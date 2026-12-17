<?php

declare(strict_types=1);

namespace Tests\Feature\Policies;

use App\Models\MindMap;
use App\Models\Node;
use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Gate;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class NodePolicyTest extends TestCase
{
    use LazilyRefreshDatabase;

    /** @return array<string, array{string}> */
    public static function abilities(): array
    {
        return ['update' => ['update'], 'reparent' => ['reparent'], 'delete' => ['delete']];
    }

    #[DataProvider('abilities')]
    public function test_node_authorization_requires_ownership_and_the_correct_map(string $ability): void
    {
        $node = Node::factory()->create();
        $map = $node->mindMap;
        $owner = $map->user;
        $otherMap = MindMap::factory()->for($owner)->create();
        $outsider = User::factory()->create();

        $this->assertTrue(Gate::forUser($owner)->allows($ability, [$node, $map]));
        $this->assertSame(404, Gate::forUser($outsider)->inspect($ability, [$node, $map])->status());
        $this->assertSame(404, Gate::forUser($owner)->inspect($ability, [$node, $otherMap])->status());
    }

    public function test_creation_and_batch_authorization_require_the_map_owner(): void
    {
        $map = MindMap::factory()->create();
        $outsider = User::factory()->create();
        foreach (['create', 'updatePositions'] as $ability) {
            $this->assertTrue(Gate::forUser($map->user)->allows($ability, [Node::class, $map]));
            $this->assertSame(404, Gate::forUser($outsider)->inspect($ability, [Node::class, $map])->status());
        }
    }
}
