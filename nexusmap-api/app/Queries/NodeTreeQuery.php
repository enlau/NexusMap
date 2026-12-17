<?php

declare(strict_types=1);

namespace App\Queries;

use App\Models\MindMap;
use App\Models\Node;
use Illuminate\Validation\ValidationException;

final class NodeTreeQuery
{
    public function parentInMap(MindMap $map, string $parentId): Node
    {
        $parent = $map->nodes()->whereKey($parentId)->first();

        if ($parent === null) {
            throw ValidationException::withMessages(['parent_id' => 'The parent must belong to this map.']);
        }

        return $parent;
    }

    /** Must run after locking the map; the root occupies level one. */
    public function assertCanAttach(MindMap $map, Node $parent, ?Node $moving = null): void
    {
        $ancestors = $map->getConnection()->select(<<<'SQL'
            WITH RECURSIVE ancestors AS (
                SELECT id, parent_id, 1 AS depth FROM nodes WHERE mind_map_id = ? AND id = ?
                UNION ALL
                SELECT n.id, n.parent_id, a.depth + 1
                FROM nodes n JOIN ancestors a ON n.id = a.parent_id
                WHERE n.mind_map_id = ?
            ) CYCLE id SET is_cycle USING path
            SELECT id, parent_id, depth, is_cycle FROM ancestors
            SQL, [$map->id, $parent->id, $map->id]);

        foreach ($ancestors as $ancestor) {
            if ($ancestor->is_cycle || $ancestor->id === $moving?->id) {
                throw ValidationException::withMessages(['parent_id' => 'A node cannot be parented beneath itself or its descendants.']);
            }
        }

        $height = $moving === null ? 1 : $this->subtreeHeight($map, $moving);

        if (count($ancestors) + $height > config('nexusmap.max_tree_levels')) {
            throw ValidationException::withMessages(['parent_id' => 'This operation exceeds the maximum tree depth.']);
        }
    }

    private function subtreeHeight(MindMap $map, Node $node): int
    {
        $result = $map->getConnection()->selectOne(<<<'SQL'
            WITH RECURSIVE branch AS (
                SELECT id, 1 AS depth FROM nodes WHERE mind_map_id = ? AND id = ?
                UNION ALL
                SELECT n.id, b.depth + 1
                FROM nodes n JOIN branch b ON n.parent_id = b.id
                WHERE n.mind_map_id = ?
            ) CYCLE id SET is_cycle USING path
            SELECT MAX(depth) AS height, bool_or(is_cycle) AS has_cycle FROM branch
            SQL, [$map->id, $node->id, $map->id]);

        if ($result->has_cycle) {
            throw ValidationException::withMessages(['parent_id' => 'The existing branch contains a cycle.']);
        }

        return (int) $result->height;
    }

    /** UNION deduplicates IDs, so even a damaged cyclic branch terminates. */
    public function deleteSubtree(MindMap $map, Node $node): int
    {
        return $map->getConnection()->delete(<<<'SQL'
            WITH RECURSIVE subtree(id) AS (
                SELECT id FROM nodes WHERE mind_map_id = ? AND id = ?
                UNION
                SELECT n.id FROM nodes n JOIN subtree s ON n.parent_id = s.id
                WHERE n.mind_map_id = ?
            )
            DELETE FROM nodes WHERE mind_map_id = ? AND id IN (SELECT id FROM subtree)
            SQL, [$map->id, $node->id, $map->id, $map->id]);
    }
}
