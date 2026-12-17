<?php

declare(strict_types=1);

namespace App\Actions\Nodes;

use App\Models\MindMap;
use App\Models\User;
use App\Support\MapMutation;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Gate;
use RuntimeException;

final class UpdateNode
{
    public function __construct(private readonly MapMutation $mutation) {}

    /** @param array{title?: string, content?: string|null, sort_order?: int, style?: array<string, string|int|float>} $attributes */
    public function handle(User $owner, string $mapId, int $expectedRevision, string $nodeId, array $attributes): MindMap
    {
        return $this->mutation->run($owner, $mapId, $expectedRevision, function (MindMap $map) use ($owner, $nodeId, $attributes): MindMap {
            $node = $map->nodes()->whereKey($nodeId)->firstOrFail();
            Gate::forUser($owner)->authorize('update', [$node, $map]);
            $values = Arr::only($attributes, ['title', 'content', 'sort_order', 'style']);

            if (array_key_exists('style', $values)) {
                $values['style'] = (object) $values['style'];
            }

            if (! $node->fill($values)->save()) {
                throw new RuntimeException('The node could not be updated.');
            }

            return $map->setRelation('nodes', $node->newCollection([$node]));
        });
    }
}
