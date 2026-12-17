<?php

declare(strict_types=1);

namespace App\Actions\MindMaps;

use App\Models\MindMap;
use App\Models\User;
use App\Support\MapMutation;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Gate;

final class UpdateMindMap
{
    public function __construct(private readonly MapMutation $mutation) {}

    /** @param array{title?: string, description?: string|null} $attributes */
    public function handle(User $owner, string $mapId, int $expectedRevision, array $attributes): MindMap
    {
        return $this->mutation->run($owner, $mapId, $expectedRevision, function (MindMap $map) use ($owner, $attributes): MindMap {
            Gate::forUser($owner)->authorize('update', $map);
            $map->fill(Arr::only($attributes, ['title', 'description']));

            return $map;
        });
    }
}
