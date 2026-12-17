<?php

declare(strict_types=1);

namespace Tests\Feature\Support;

use App\Exceptions\RevisionConflictException;
use App\Models\MindMap;
use App\Models\User;
use App\Support\MapMutation;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use InvalidArgumentException;
use RuntimeException;
use Tests\TestCase;

class MapMutationTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_commits_the_write_and_increments_revision_and_timestamp_once(): void
    {
        $this->travelTo(now()->startOfSecond());
        $map = MindMap::factory()->create();
        $this->travel(1)->minute();

        $result = (new MapMutation)->run($map->user, $map->id, 1, function (MindMap $locked): MindMap {
            $locked->title = 'Updated map';
            $locked->root->update(['title' => 'Updated root']);

            return $locked;
        });

        $this->assertSame(2, $result->revision);
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'title' => 'Updated map', 'revision' => 2]);
        $this->assertDatabaseHas('nodes', ['id' => $map->root->id, 'title' => 'Updated root']);
        $this->assertTrue($map->fresh()->updated_at->equalTo(now()));
    }

    public function test_stale_revision_returns_a_409_exception_without_running_the_write(): void
    {
        $map = MindMap::factory()->create();
        $mutation = new MapMutation;
        $mutation->run($map->user, $map->id, 1, fn (MindMap $locked): bool => $locked->update(['title' => 'First write']));

        try {
            $mutation->run($map->user, $map->id, 1, function (MindMap $locked): void {
                $this->fail('A stale mutation must not execute.');
            });
            $this->fail('Expected a revision conflict.');
        } catch (RevisionConflictException $exception) {
            $this->assertSame(409, $exception->getStatusCode());
            $this->assertSame(1, $exception->expectedRevision);
            $this->assertSame(2, $exception->actualRevision);
        }

        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'title' => 'First write', 'revision' => 2]);
    }

    public function test_failed_mutations_roll_back_all_writes_and_revision(): void
    {
        $map = MindMap::factory()->create();
        $root = $map->root;

        try {
            (new MapMutation)->run($map->user, $map->id, 1, function (MindMap $locked): void {
                $locked->update(['title' => 'Must roll back']);
                $locked->root->update(['x' => 100]);
                throw new RuntimeException('Mutation failed');
            });
            $this->fail('Expected the mutation to fail.');
        } catch (RuntimeException $exception) {
            $this->assertSame('Mutation failed', $exception->getMessage());
        }

        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'title' => $map->title, 'revision' => 1]);
        $this->assertDatabaseHas('nodes', ['id' => $root->id, 'x' => 0]);
    }

    public function test_other_owners_cannot_execute_mutations(): void
    {
        $map = MindMap::factory()->create();
        $otherUser = User::factory()->create();

        try {
            (new MapMutation)->run($otherUser, $map->id, 1, function (MindMap $locked): void {
                $this->fail('An unauthorized mutation must not execute.');
            });
            $this->fail('Expected an inaccessible map.');
        } catch (ModelNotFoundException) {
            $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 1]);
        }
    }

    public function test_rejects_nonpositive_expected_revision(): void
    {
        $this->expectException(InvalidArgumentException::class);

        (new MapMutation)->run(User::factory()->make(), 'unused', 0, function (MindMap $locked): void {
            $this->fail('An invalid revision must not execute.');
        });
    }

    public function test_deletion_does_not_recreate_the_map(): void
    {
        $map = MindMap::factory()->create();

        (new MapMutation)->run($map->user, $map->id, 1, fn (MindMap $locked): ?bool => $locked->delete());

        $this->assertModelMissing($map);
        $this->assertDatabaseMissing('nodes', ['mind_map_id' => $map->id]);
    }
}
