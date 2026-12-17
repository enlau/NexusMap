<?php

declare(strict_types=1);

namespace Tests\Feature\Actions\MindMaps;

use App\Actions\MindMaps\CreateMindMap;
use App\Actions\MindMaps\DeleteMindMap;
use App\Actions\MindMaps\UpdateMindMap;
use App\Models\MindMap;
use App\Models\Node;
use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Event;
use RuntimeException;
use Tests\TestCase;

class MapLifecycleTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_cancelled_root_save_cannot_commit_an_empty_map(): void
    {
        $owner = User::factory()->create();
        Event::listen('eloquent.creating: '.Node::class, static fn (): bool => false);

        try {
            $this->app->make(CreateMindMap::class)->handle($owner, 'Cancelled');
            $this->fail('Expected root creation to fail.');
        } catch (RuntimeException $exception) {
            $this->assertSame('The root node could not be created.', $exception->getMessage());
        } finally {
            Event::forget('eloquent.creating: '.Node::class);
        }

        $this->assertDatabaseCount('mind_maps', 0);
        $this->assertDatabaseCount('nodes', 0);
    }

    public function test_failure_after_map_update_rolls_back_metadata_and_revision(): void
    {
        $map = MindMap::factory()->create();
        $owner = $map->user;
        Event::listen('eloquent.updated: '.MindMap::class, static function (): never {
            throw new RuntimeException('Update failed');
        });

        try {
            $this->app->make(UpdateMindMap::class)->handle($owner, $map->id, 1, ['title' => 'Rollback']);
            $this->fail('Expected update failure.');
        } catch (RuntimeException $exception) {
            $this->assertSame('Update failed', $exception->getMessage());
        } finally {
            Event::forget('eloquent.updated: '.MindMap::class);
        }

        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'title' => $map->title, 'revision' => 1]);
    }

    public function test_failure_after_delete_restores_map_and_cascaded_nodes(): void
    {
        $map = MindMap::factory()->create();
        $child = Node::factory()->for($map)->create();
        $owner = $map->user;
        Event::listen('eloquent.deleted: '.MindMap::class, static function (): never {
            throw new RuntimeException('Delete failed');
        });

        try {
            $this->app->make(DeleteMindMap::class)->handle($owner, $map->id, 1);
            $this->fail('Expected delete failure.');
        } catch (RuntimeException $exception) {
            $this->assertSame('Delete failed', $exception->getMessage());
        } finally {
            Event::forget('eloquent.deleted: '.MindMap::class);
        }

        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 1]);
        $this->assertModelExists($child);
        $this->assertModelExists($map->root);
    }
}
