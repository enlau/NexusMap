<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\MindMap;
use App\Models\Node;
use App\Models\User;
use Illuminate\Auth\Access\Response;

final class NodePolicy
{
    public function create(User $user, MindMap $map): Response
    {
        return $this->owns($user, $map);
    }

    public function updatePositions(User $user, MindMap $map): Response
    {
        return $this->owns($user, $map);
    }

    public function update(User $user, Node $node, MindMap $map): Response
    {
        return $this->owns($user, $map, $node);
    }

    public function reparent(User $user, Node $node, MindMap $map): Response
    {
        return $this->owns($user, $map, $node);
    }

    public function delete(User $user, Node $node, MindMap $map): Response
    {
        return $this->owns($user, $map, $node);
    }

    private function owns(User $user, MindMap $map, ?Node $node = null): Response
    {
        return $user->id === $map->user_id && ($node === null || $node->mind_map_id === $map->id)
            ? Response::allow() : Response::denyAsNotFound();
    }
}
