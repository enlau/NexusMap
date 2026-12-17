<?php

declare(strict_types=1);

namespace App\Actions\MindMaps;

use App\Models\MindMap;
use App\Models\User;
use Illuminate\Support\Facades\Gate;
use RuntimeException;

final class CreateMindMap
{
    public function handle(User $owner, string $title, ?string $description = null): MindMap
    {
        Gate::forUser($owner)->authorize('create', MindMap::class);

        return $owner->getConnection()->transaction(function () use ($owner, $title, $description): MindMap {
            $map = $owner->mindMaps()->make(['title' => $title, 'description' => $description]);

            if (! $map->save()) {
                throw new RuntimeException('The map could not be created.');
            }

            $root = $map->nodes()->make(['title' => $title, 'x' => 0, 'y' => 0]);
            $root->parent_id = null;

            if (! $root->save()) {
                throw new RuntimeException('The root node could not be created.');
            }

            $map->setRelation('nodes', $root->newCollection([$root]));
            $map->setRelation('root', $root);

            return $map;
        });
    }
}
