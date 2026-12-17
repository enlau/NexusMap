<?php

declare(strict_types=1);

namespace App\Actions\Nodes;

use App\Models\MindMap;
use App\Models\Node;
use App\Models\User;
use App\Support\MapMutation;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;
use stdClass;

final class UpdateNodePositions
{
    public function __construct(private readonly MapMutation $mutation) {}

    /** @param list<array{id: string, x: int|float, y: int|float}> $positions */
    public function handle(User $owner, string $mapId, int $expectedRevision, array $positions): MindMap
    {
        return $this->mutation->run($owner, $mapId, $expectedRevision, function (MindMap $map) use ($owner, $positions): MindMap {
            Gate::forUser($owner)->authorize('updatePositions', [Node::class, $map]);
            $ids = array_map(static fn (array $position): string => strtolower($position['id']), $positions);

            if ($ids === [] || count($ids) > config('nexusmap.max_position_batch') || count(array_unique($ids)) !== count($ids)) {
                throw ValidationException::withMessages(['positions' => 'Provide a bounded batch of distinct node IDs.']);
            }

            if ($map->nodes()->whereKey($ids)->count() !== count($ids)) {
                throw ValidationException::withMessages(['positions' => 'Every node must belong to this map.']);
            }

            $rows = $map->getConnection()->select(<<<'SQL'
                UPDATE nodes AS n SET x = p.x, y = p.y, updated_at = ?
                FROM jsonb_to_recordset(CAST(? AS jsonb)) AS p(id uuid, x numeric, y numeric)
                WHERE n.id = p.id AND n.mind_map_id = ?
                RETURNING n.*
                SQL, [$map->freshTimestampString(), json_encode($positions, JSON_THROW_ON_ERROR), $map->id], false);

            $nodes = array_map(static fn (stdClass $row): Node => (new Node)->newFromBuilder((array) $row, $map->getConnectionName()), $rows);

            return $map->setRelation('nodes', (new Node)->newCollection($nodes)->sortBy('id')->values());
        });
    }
}
