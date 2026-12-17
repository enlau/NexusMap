<?php

declare(strict_types=1);

namespace App\Actions\Nodes;

use App\Models\MindMap;
use App\Models\User;
use App\Queries\NodeTreeQuery;
use App\Support\MapMutation;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;
use RuntimeException;

final class ReparentNode
{
    public function __construct(private readonly MapMutation $mutation, private readonly NodeTreeQuery $tree) {}

    public function handle(User $owner, string $mapId, int $expectedRevision, string $nodeId, string $parentId): MindMap
    {
        return $this->mutation->run($owner, $mapId, $expectedRevision, function (MindMap $map) use ($owner, $nodeId, $parentId): MindMap {
            $node = $map->nodes()->whereKey($nodeId)->firstOrFail();
            Gate::forUser($owner)->authorize('reparent', [$node, $map]);

            if ($node->parent_id === null) {
                throw ValidationException::withMessages(['parent_id' => 'The root node cannot be reparented.']);
            }

            $parent = $this->tree->parentInMap($map, $parentId);
            $this->tree->assertCanAttach($map, $parent, $node);
            $node->parent()->associate($parent);

            if (! $node->save()) {
                throw new RuntimeException('The node could not be reparented.');
            }

            return $map->setRelation('nodes', $node->newCollection([$node]));
        });
    }
}
