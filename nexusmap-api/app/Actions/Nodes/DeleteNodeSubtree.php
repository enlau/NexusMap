<?php

declare(strict_types=1);

namespace App\Actions\Nodes;

use App\Models\MindMap;
use App\Models\User;
use App\Queries\NodeTreeQuery;
use App\Support\MapMutation;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

final class DeleteNodeSubtree
{
    public function __construct(private readonly MapMutation $mutation, private readonly NodeTreeQuery $tree) {}

    public function handle(User $owner, string $mapId, int $expectedRevision, string $nodeId): MindMap
    {
        return $this->mutation->run($owner, $mapId, $expectedRevision, function (MindMap $map) use ($owner, $nodeId): MindMap {
            $node = $map->nodes()->whereKey($nodeId)->firstOrFail();
            Gate::forUser($owner)->authorize('delete', [$node, $map]);

            if ($node->parent_id === null) {
                throw ValidationException::withMessages(['node' => 'The root node cannot be deleted.']);
            }

            $this->tree->deleteSubtree($map, $node);

            return $map;
        });
    }
}
