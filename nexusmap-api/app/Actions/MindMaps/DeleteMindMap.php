<?php

declare(strict_types=1);

namespace App\Actions\MindMaps;

use App\Models\MindMap;
use App\Models\User;
use App\Support\MapMutation;
use Illuminate\Support\Facades\Gate;
use RuntimeException;

final class DeleteMindMap
{
    public function __construct(private readonly MapMutation $mutation) {}

    public function handle(User $owner, string $mapId, int $expectedRevision): void
    {
        $this->mutation->run($owner, $mapId, $expectedRevision, function (MindMap $map) use ($owner): void {
            Gate::forUser($owner)->authorize('delete', $map);

            if (! $map->delete()) {
                throw new RuntimeException('The map could not be deleted.');
            }
        });
    }
}
