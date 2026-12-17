<?php

declare(strict_types=1);

namespace App\Support;

use App\Exceptions\RevisionConflictException;
use App\Models\MindMap;
use App\Models\User;
use Closure;
use InvalidArgumentException;
use RuntimeException;

final class MapMutation
{
    /**
     * Serialize writes to one owned map and advance its revision once.
     *
     * The callback must use the locked model and its connection for all writes.
     * It must not change the map's identity, owner, or revision. For deletion,
     * call delete() on this model. Dispatch external side effects after commit.
     * Return the model, rather than a prebuilt array, to see the new revision.
     *
     * @template TResult
     *
     * @param  Closure(MindMap): TResult  $mutation
     * @return TResult
     */
    public function run(User $actor, string $mapId, int $expectedRevision, Closure $mutation): mixed
    {
        if ($expectedRevision < 1) {
            throw new InvalidArgumentException('The expected revision must be positive.');
        }

        $prototype = new MindMap;

        return $prototype->getConnection()->transaction(function () use ($prototype, $actor, $mapId, $expectedRevision, $mutation): mixed {
            $map = $prototype->newQuery()
                ->whereBelongsTo($actor, 'user')
                ->whereKey($mapId)
                ->lockForUpdate()
                ->firstOrFail();

            if ($map->revision !== $expectedRevision) {
                throw new RevisionConflictException($expectedRevision, $map->revision);
            }

            $result = $mutation($map);

            if ($map->exists) {
                $map->revision = $expectedRevision + 1;

                if (! $map->save()) {
                    throw new RuntimeException('The map revision could not be saved.');
                }
            }

            return $result;
        });
    }
}
