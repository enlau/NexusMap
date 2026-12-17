<?php

declare(strict_types=1);

namespace App\Actions\Nodes;

use App\Models\MindMap;
use App\Models\Node;
use App\Models\User;
use App\Queries\NodeTreeQuery;
use App\Support\MapMutation;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;
use RuntimeException;

final class CreateNode
{
    public function __construct(private readonly MapMutation $mutation, private readonly NodeTreeQuery $tree) {}

    /** @param array{title: string, content?: string|null, x?: int|float, y?: int|float, sort_order?: int, style?: array<string, string|int|float>} $attributes */
    public function handle(User $owner, string $mapId, int $expectedRevision, string $parentId, array $attributes): MindMap
    {
        return $this->mutation->run($owner, $mapId, $expectedRevision, function (MindMap $map) use ($owner, $parentId, $attributes): MindMap {
            Gate::forUser($owner)->authorize('create', [Node::class, $map]);
            $parent = $this->tree->parentInMap($map, $parentId);

            if ($map->nodes()->count() >= config('nexusmap.max_nodes_per_map')) {
                throw ValidationException::withMessages(['parent_id' => 'This map has reached its node limit.']);
            }

            $this->tree->assertCanAttach($map, $parent);
            $values = Arr::only($attributes, ['title', 'content', 'x', 'y', 'sort_order', 'style']);

            if (array_key_exists('style', $values)) {
                $values['style'] = (object) $values['style'];
            }

            $node = $map->nodes()->make($values);
            $node->parent()->associate($parent);

            if (! $node->save()) {
                throw new RuntimeException('The node could not be created.');
            }

            return $map->setRelation('nodes', $node->newCollection([$node]));
        });
    }
}
