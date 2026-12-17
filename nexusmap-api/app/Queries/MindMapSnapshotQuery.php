<?php

declare(strict_types=1);

namespace App\Queries;

use App\Models\MindMap;
use App\Models\Node;
use App\Models\User;
use Illuminate\Support\Facades\Gate;
use stdClass;

final class MindMapSnapshotQuery
{
    /** A single PostgreSQL statement gives metadata and nodes the same MVCC snapshot. */
    public function fetch(User $owner, string $mapId): MindMap
    {
        $nodes = Node::query()
            ->selectRaw("COALESCE(jsonb_agg(to_jsonb(nodes) ORDER BY parent_id NULLS FIRST, sort_order, id), '[]'::jsonb)")
            ->whereColumn('nodes.mind_map_id', 'mind_maps.id');

        $map = MindMap::query()
            ->whereBelongsTo($owner, 'user')
            ->whereKey($mapId)
            ->select('mind_maps.*')
            ->selectSub($nodes, 'snapshot_nodes')
            ->firstOrFail();

        Gate::forUser($owner)->authorize('view', $map);

        /** @var list<stdClass> $rows */
        $rows = json_decode($map->getAttribute('snapshot_nodes'), false, 512, JSON_THROW_ON_ERROR);
        $map->offsetUnset('snapshot_nodes');

        $models = array_map(static function (stdClass $row) use ($map): Node {
            $attributes = (array) $row;
            $attributes['style'] = json_encode($row->style, JSON_THROW_ON_ERROR);

            return (new Node)->newFromBuilder($attributes, $map->getConnectionName());
        }, $rows);

        return $map->setRelation('nodes', (new Node)->newCollection($models));
    }
}
