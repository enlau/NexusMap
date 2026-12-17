<?php

declare(strict_types=1);

namespace Tests\Feature\MindMaps;

use App\Models\MindMap;
use App\Models\Node;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\Fixtures\EnforceCsrfToken;
use Tests\TestCase;

class SaveSnapshotTest extends TestCase
{
    use LazilyRefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withHeader('Origin', 'http://localhost:5173');
    }

    /** @return array<string, mixed> */
    private function topic(string $id, ?string $parent = null): array
    {
        return ['id' => $id, 'parent_id' => $parent, 'title' => 'Saved topic', 'content' => 'Preserved content', 'x' => 123.125, 'y' => -45.75, 'sort_order' => 2, 'style' => ['color' => '#123456', 'shape' => 'rounded']];
    }

    public function test_saves_a_full_tree_once_and_preserves_ids_and_metadata(): void
    {
        $map = MindMap::factory()->create();
        $deleted = Node::factory()->for($map)->create();
        $child = (string) Str::uuid();
        $grandchild = (string) Str::uuid();
        $createdAt = $map->root->created_at;
        $this->actingAs($map->user, 'web');

        $this->patchJson('/api/v1/mind-maps/'.$map->id.'/snapshot', ['expected_revision' => 1, 'nodes' => [
            $this->topic($grandchild, $child), $this->topic($child, $map->root->id), $this->topic($map->root->id),
        ]])->assertOk()->assertExactJson(['data' => ['id' => $map->id, 'revision' => 2]]);

        $this->assertDatabaseCount('nodes', 3);
        $this->assertDatabaseMissing('nodes', ['id' => $deleted->id]);
        $this->assertDatabaseHas('nodes', ['id' => $grandchild, 'parent_id' => $child, 'mind_map_id' => $map->id, 'content' => 'Preserved content', 'x' => 123.125, 'y' => -45.75]);
        $this->assertSame('#123456', Node::findOrFail($child)->style->color);
        $this->assertSame($createdAt->toISOString(), $map->root()->firstOrFail()->created_at->toISOString());
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 2, 'title' => $map->title]);
    }

    public function test_persists_measured_dimensions_with_paragraph_content(): void
    {
        $map = MindMap::factory()->create();
        $this->actingAs($map->user, 'web');
        $node = $this->topic($map->root->id);
        $node['style']['width'] = 220;
        $node['style']['height'] = 412.125;
        $node['content'] = "First paragraph.\nSecond paragraph.";

        $this->patchJson('/api/v1/mind-maps/'.$map->id.'/snapshot', ['expected_revision' => 1, 'nodes' => [$node]])
            ->assertOk()->assertJsonPath('data.revision', 2);
        $this->getJson('/api/v1/mind-maps/'.$map->id)
            ->assertOk()->assertJsonPath('data.nodes.0.style.width', 220)
            ->assertJsonPath('data.nodes.0.style.height', 412.125)
            ->assertJsonPath('data.nodes.0.content', $node['content']);
    }

    /** @return array<string, array{mixed}> */
    public static function invalidDimensions(): array
    {
        return ['zero' => [0], 'negative' => [-1], 'string' => ['220'], 'null' => [null], 'oversized' => [1000001]];
    }

    #[DataProvider('invalidDimensions')]
    public function test_rejects_invalid_dimensions_without_advancing_revision(mixed $dimension): void
    {
        $map = MindMap::factory()->create();
        $this->actingAs($map->user, 'web');
        $node = $this->topic($map->root->id);
        $node['style']['height'] = $dimension;
        $this->patchJson('/api/v1/mind-maps/'.$map->id.'/snapshot', ['expected_revision' => 1, 'nodes' => [$node]])
            ->assertUnprocessable()->assertJsonValidationErrors('nodes.0.style.height');
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 1]);
        $this->assertDatabaseHas('nodes', ['id' => $map->root->id, 'title' => $map->root->title]);
    }

    public function test_returns_409_for_stale_snapshot_without_changing_nodes(): void
    {
        $map = MindMap::factory()->create(['revision' => 3]);
        $this->actingAs($map->user, 'web');

        $this->patchJson('/api/v1/mind-maps/'.$map->id.'/snapshot', ['expected_revision' => 2, 'nodes' => [$this->topic($map->root->id)]])->assertConflict();

        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 3]);
        $this->assertDatabaseHas('nodes', ['id' => $map->root->id, 'title' => $map->root->title]);
    }

    public function test_requires_session_authentication_and_csrf(): void
    {
        $map = MindMap::factory()->create();
        $payload = ['expected_revision' => 1, 'nodes' => [$this->topic($map->root->id)]];
        $this->patchJson('/api/v1/mind-maps/'.$map->id.'/snapshot', $payload)->assertUnauthorized();
        $this->actingAs($map->user, 'web');
        config(['sanctum.middleware.validate_csrf_token' => EnforceCsrfToken::class]);

        $this->patchJson('/api/v1/mind-maps/'.$map->id.'/snapshot', $payload)->assertStatus(419);

        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 1]);
    }

    public function test_cannot_save_another_owners_map_or_reuse_their_node_ids(): void
    {
        $map = MindMap::factory()->create();
        $other = MindMap::factory()->create();
        $this->actingAs($map->user, 'web');

        $this->patchJson('/api/v1/mind-maps/'.$other->id.'/snapshot', ['expected_revision' => 1, 'nodes' => [$this->topic($other->root->id)]])->assertNotFound();
        $this->patchJson('/api/v1/mind-maps/'.$map->id.'/snapshot', ['expected_revision' => 1, 'nodes' => [$this->topic($map->root->id), $this->topic($other->root->id, $map->root->id)]])->assertUnprocessable()->assertJsonValidationErrors('nodes');

        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 1]);
        $this->assertDatabaseHas('nodes', ['id' => $other->root->id, 'mind_map_id' => $other->id]);
    }

    /** @return array<string, array{string}> */
    public static function invalidTrees(): array
    {
        return array_map(static fn (string $case): array => [$case], array_combine(
            ['missing-root', 'two-roots', 'cycle', 'missing-parent', 'duplicate', 'depth', 'node-limit', 'coordinate', 'title', 'style', 'extra-key', 'revision-type'],
            ['missing-root', 'two-roots', 'cycle', 'missing-parent', 'duplicate', 'depth', 'node-limit', 'coordinate', 'title', 'style', 'extra-key', 'revision-type'],
        ));
    }

    #[DataProvider('invalidTrees')]
    public function test_returns_422_for_invalid_snapshots_without_partial_writes(string $case): void
    {
        $map = MindMap::factory()->create();
        $root = $map->root->id;
        $child = (string) Str::uuid();
        $grandchild = (string) Str::uuid();
        $nodes = [$this->topic($root), $this->topic($child, $root), $this->topic($grandchild, $child)];
        $revision = 1;
        switch ($case) {
            case 'missing-root': $nodes = [$this->topic($child)];
                break;
            case 'two-roots': $nodes[1]['parent_id'] = null;
                break;
            case 'cycle': $nodes[1]['parent_id'] = $grandchild;
                break;
            case 'missing-parent': $nodes[1]['parent_id'] = (string) Str::uuid();
                break;
            case 'duplicate': $nodes[] = $nodes[1];
                break;
            case 'depth': config(['nexusmap.max_tree_levels' => 2]);
                break;
            case 'node-limit': config(['nexusmap.max_nodes_per_map' => 2]);
                break;
            case 'coordinate': $nodes[0]['x'] = 1000001;
                break;
            case 'title': $nodes[0]['title'] = str_repeat('x', 256);
                break;
            case 'style': $nodes[0]['style'] = ['shape' => 'script'];
                break;
            case 'extra-key': $nodes[0]['mind_map_id'] = (string) Str::uuid();
                break;
            case 'revision-type': $revision = '1';
                break;
        }
        $this->actingAs($map->user, 'web');

        $this->patchJson('/api/v1/mind-maps/'.$map->id.'/snapshot', ['expected_revision' => $revision, 'nodes' => $nodes])->assertUnprocessable()->assertJsonStructure(['message', 'errors']);

        $this->assertDatabaseCount('nodes', 1);
        $this->assertDatabaseHas('nodes', ['id' => $root, 'title' => $map->root->title]);
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 1]);
    }

    public function test_saves_more_than_one_insert_batch_without_losing_parent_links(): void
    {
        $map = MindMap::factory()->create();
        $root = $map->root->id;
        $nodes = [$this->topic($root)];
        for ($index = 0; $index < 501; $index++) {
            $nodes[] = $this->topic((string) Str::uuid(), $root);
        }
        $this->actingAs($map->user, 'web');

        $this->patchJson('/api/v1/mind-maps/'.$map->id.'/snapshot', ['expected_revision' => 1, 'nodes' => $nodes])
            ->assertOk()->assertJsonPath('data.revision', 2);

        $this->assertDatabaseCount('nodes', 502);
        $this->assertSame(501, $map->nodes()->where('parent_id', $root)->count());
        $this->assertDatabaseHas('nodes', ['id' => $nodes[501]['id'], 'parent_id' => $root, 'mind_map_id' => $map->id]);
    }

    public function test_revision_failure_rolls_back_the_entire_replacement(): void
    {
        $map = MindMap::factory()->create();
        $this->actingAs($map->user, 'web');
        Event::listen('eloquent.updating: '.MindMap::class, static function (): never {
            throw new RuntimeException('Revision write failed');
        });
        try {
            $this->patchJson('/api/v1/mind-maps/'.$map->id.'/snapshot', ['expected_revision' => 1, 'nodes' => [$this->topic($map->root->id)]])->assertStatus(500);
        } finally {
            Event::forget('eloquent.updating: '.MindMap::class);
        }
        $this->assertDatabaseHas('nodes', ['id' => $map->root->id, 'title' => $map->root->title]);
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 1]);
    }
}
