<?php

declare(strict_types=1);

namespace Tests\Feature\Policies;

use App\Models\MindMap;
use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Gate;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class MindMapPolicyTest extends TestCase
{
    use LazilyRefreshDatabase;

    /** @return array<string, array{string}> */
    public static function abilities(): array
    {
        return ['read' => ['view'], 'edit' => ['update'], 'delete' => ['delete']];
    }

    #[DataProvider('abilities')]
    public function test_only_owners_can_access_existing_maps(string $ability): void
    {
        $map = MindMap::factory()->create();
        $outsider = User::factory()->create();

        $this->assertTrue(Gate::forUser($map->user)->allows($ability, $map));
        $denial = Gate::forUser($outsider)->inspect($ability, $map);
        $this->assertTrue($denial->denied());
        $this->assertSame(404, $denial->status());
    }

    public function test_authenticated_users_can_create_and_list_maps(): void
    {
        $user = User::factory()->create();

        $this->assertTrue(Gate::forUser($user)->allows('viewAny', MindMap::class));
        $this->assertTrue(Gate::forUser($user)->allows('create', MindMap::class));
    }
}
