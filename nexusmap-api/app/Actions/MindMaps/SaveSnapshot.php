<?php

declare(strict_types=1);

namespace App\Actions\MindMaps;

use App\Models\MindMap;
use App\Models\User;
use App\Support\MapMutation;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

final class SaveSnapshot
{
    public function __construct(private readonly MapMutation $mutation) {}

    /** @param list<array{id: string, parent_id: ?string, title: string, content: ?string, x: int|float, y: int|float, sort_order: int, style: array<string, string|int|float>}> $nodes */
    public function handle(User $owner, string $mapId, int $expectedRevision, array $nodes): MindMap
    {
        return $this->mutation->run($owner, $mapId, $expectedRevision, function (MindMap $map) use ($owner, $nodes): MindMap {
            Gate::forUser($owner)->authorize('update', $map);
            $existing = $map->nodes()->get()->keyBy('id');
            $rootId = $existing->firstWhere('parent_id', null)?->id;
            $byId = array_column($nodes, null, 'id');
            $children = [];
            $roots = [];
            foreach ($nodes as $node) {
                if ($node['parent_id'] === null) {
                    $roots[] = $node['id'];
                } else {
                    if (! isset($byId[$node['parent_id']])) {
                        throw ValidationException::withMessages(['nodes' => 'Every parent must belong to this snapshot.']);
                    }
                    $children[$node['parent_id']][] = $node['id'];
                }
            }
            if (count($roots) !== 1 || $roots[0] !== $rootId) {
                throw ValidationException::withMessages(['nodes' => 'The existing root must be preserved as the only root.']);
            }
            $ordered = [];
            $level = $roots;
            $depth = 0;
            while ($level !== []) {
                if (++$depth > config('nexusmap.max_tree_levels')) {
                    throw ValidationException::withMessages(['nodes' => 'The tree exceeds its depth limit.']);
                }
                $next = [];
                foreach ($level as $id) {
                    $ordered[] = $byId[$id];
                    foreach ($children[$id] ?? [] as $child) {
                        $next[] = $child;
                    }
                }
                $level = $next;
            }
            if (count($ordered) !== count($nodes)) {
                throw ValidationException::withMessages(['nodes' => 'The snapshot must be a connected tree without cycles.']);
            }
            $connection = $map->getConnection();
            if ($connection->table('nodes')->whereIn('id', array_keys($byId))->where('mind_map_id', '<>', $map->id)->exists()) {
                throw ValidationException::withMessages(['nodes' => 'A topic identifier is unavailable.']);
            }
            $now = now();
            $rows = array_map(static fn (array $node): array => [
                ...$node,
                'mind_map_id' => $map->id,
                'style' => json_encode((object) $node['style'], JSON_THROW_ON_ERROR),
                'created_at' => $existing->get($node['id'])?->created_at ?? $now,
                'updated_at' => $now,
            ], $ordered);

            /** The complete replacement is invisible until commit; IDs and creation dates survive. */
            $map->nodes()->delete();
            foreach (array_chunk($rows, 500) as $batch) {
                $connection->table('nodes')->insert($batch);
            }

            return $map;
        });
    }
}
