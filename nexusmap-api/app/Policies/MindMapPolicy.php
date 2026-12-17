<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\MindMap;
use App\Models\User;
use Illuminate\Auth\Access\Response;

final class MindMapPolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function create(User $user): bool
    {
        return true;
    }

    public function view(User $user, MindMap $map): Response
    {
        return $this->owns($user, $map);
    }

    public function update(User $user, MindMap $map): Response
    {
        return $this->owns($user, $map);
    }

    public function delete(User $user, MindMap $map): Response
    {
        return $this->owns($user, $map);
    }

    private function owns(User $user, MindMap $map): Response
    {
        return $user->id === $map->user_id ? Response::allow() : Response::denyAsNotFound();
    }
}
