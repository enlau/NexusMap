<?php

declare(strict_types=1);

namespace Tests\Feature\MindMaps;

use App\Models\MindMap;
use App\Models\Node;
use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\Fixtures\EnforceCsrfToken;
use Tests\TestCase;

class MindMapTest extends TestCase
{
    use LazilyRefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withHeader('Origin', 'http://localhost:5173');
    }

    public function test_creates_an_owned_map_with_exactly_one_central_root_at_revision_one(): void
    {
        $owner = User::factory()->create();
        $other = User::factory()->create();
        $this->actingAs($owner, 'web');

        $response = $this->postJson('/api/v1/mind-maps', [
            'title' => 'Launch plan', 'description' => 'Initial ideas',
            'user_id' => $other->id, 'revision' => 80, 'nodes' => [['x' => 100]],
        ])->assertCreated()->assertJsonPath('data.revision', 1)->assertJsonCount(1, 'data.nodes');

        $map = MindMap::query()->sole();
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'user_id' => $owner->id, 'revision' => 1]);
        $this->assertDatabaseHas('nodes', ['mind_map_id' => $map->id, 'parent_id' => null, 'x' => 0, 'y' => 0, 'title' => 'Launch plan']);
        $this->assertDatabaseCount('nodes', 1);
        $response->assertJsonPath('data.nodes.0.parent_id', null)->assertJsonPath('data.nodes.0.x', 0);
        $this->assertTrue(Str::isUuid($response->json('data.id')));
        $this->assertTrue(Str::isUuid($response->json('data.nodes.0.id')));
        $this->assertIsInt($response->json('data.nodes.0.x'));
        $this->assertStringContainsString('"style":{}', $response->getContent());
    }

    public function test_snapshot_includes_root_children_and_grandchildren_as_a_flat_array(): void
    {
        $map = MindMap::factory()->create(['title' => 'Canvas']);
        $child = Node::factory()->for($map)->create(['x' => -123.456, 'y' => 45.125, 'style' => (object) ['color' => '#123456']]);
        $grandchild = Node::factory()->for($map)->create(['parent_id' => $child->id]);
        $other = MindMap::factory()->create();
        $this->actingAs($map->user, 'web');

        $response = $this->getJson('/api/v1/mind-maps/'.$map->id)->assertOk()
            ->assertJsonPath('data.title', 'Canvas')->assertJsonPath('data.revision', 1)
            ->assertJsonCount(3, 'data.nodes')->assertHeader('Cache-Control', 'no-store, private');

        $nodes = collect($response->json('data.nodes'))->keyBy('id');
        $this->assertSame($child->id, $nodes[$grandchild->id]['parent_id']);
        $this->assertSame(-123.456, $nodes[$child->id]['x']);
        $this->assertSame('#123456', $nodes[$child->id]['style']['color']);
        $this->assertArrayNotHasKey('children', $nodes[$child->id]);
        $this->assertArrayNotHasKey($other->root->id, $nodes->all());
        $this->assertSame($map->root->id, $response->json('data.nodes.0.id'));
        $this->assertArrayNotHasKey('user_id', $response->json('data'));
        $this->assertArrayNotHasKey('snapshot_nodes', $response->json('data'));
    }

    public function test_lists_only_owned_maps_with_pagination_and_deterministic_order(): void
    {
        $owner = User::factory()->create();
        $maps = MindMap::factory()->count(3)->for($owner)->create(['updated_at' => '2026-01-01 00:00:00']);
        MindMap::factory()->count(2)->create();
        $this->actingAs($owner, 'web');
        $expectedIds = $maps->sortByDesc('id')->pluck('id')->values()->all();

        $first = $this->getJson('/api/v1/mind-maps?per_page=2')->assertOk()->assertJsonPath('meta.total', 3);
        $second = $this->getJson('/api/v1/mind-maps?per_page=2&page=2')->assertOk();

        $this->assertSame(array_slice($expectedIds, 0, 2), array_column($first->json('data'), 'id'));
        $this->assertSame([$expectedIds[2]], array_column($second->json('data'), 'id'));
        $this->assertArrayNotHasKey('nodes', $first->json('data.0'));
    }

    public function test_updates_metadata_once_and_cannot_overwrite_ownership_revision_or_nodes(): void
    {
        $map = MindMap::factory()->create(['title' => 'Original', 'description' => 'Details']);
        $other = User::factory()->create();
        $this->actingAs($map->user, 'web');

        $this->patchJson('/api/v1/mind-maps/'.$map->id, [
            'title' => 'Renamed', 'description' => null, 'expected_revision' => 1,
            'user_id' => $other->id, 'revision' => 999, 'nodes' => [],
        ])->assertOk()->assertJsonPath('data.revision', 2)->assertJsonPath('data.description', null);

        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'user_id' => $map->user_id, 'revision' => 2, 'title' => 'Renamed']);
        $this->assertDatabaseHas('nodes', ['id' => $map->root->id, 'title' => 'Original', 'x' => 0, 'y' => 0]);
    }

    public function test_description_can_be_cleared_without_renaming_the_map(): void
    {
        $map = MindMap::factory()->create(['description' => 'Details']);
        $this->actingAs($map->user, 'web');

        $this->patchJson('/api/v1/mind-maps/'.$map->id, ['description' => null, 'expected_revision' => 1])
            ->assertOk()->assertJsonPath('data.title', $map->title)->assertJsonPath('data.description', null);
    }

    public function test_deletion_removes_all_descendants_and_preserves_other_maps(): void
    {
        $map = MindMap::factory()->create();
        $child = Node::factory()->for($map)->create();
        Node::factory()->for($map)->create(['parent_id' => $child->id]);
        $other = MindMap::factory()->create();
        $this->actingAs($map->user, 'web');

        $this->deleteJson('/api/v1/mind-maps/'.$map->id, ['expected_revision' => 1])->assertNoContent();

        $this->assertModelMissing($map);
        $this->assertDatabaseMissing('nodes', ['mind_map_id' => $map->id]);
        $this->assertModelExists($other->root);
        $this->getJson('/api/v1/mind-maps/'.$map->id)->assertNotFound();
    }

    /** @return array<string, array{string}> */
    public static function existingMapMethods(): array
    {
        return ['snapshot' => ['GET'], 'update' => ['PATCH'], 'delete' => ['DELETE']];
    }

    #[DataProvider('existingMapMethods')]
    public function test_foreign_and_missing_maps_return_404_without_changes(string $method): void
    {
        $map = MindMap::factory()->create();
        $this->actingAs(User::factory()->create(), 'web');
        $data = ['title' => 'Intrusion', 'expected_revision' => 1];

        $this->json($method, '/api/v1/mind-maps/'.$map->id, $data)->assertNotFound();
        $this->json($method, '/api/v1/mind-maps/'.Str::uuid(), $data)->assertNotFound();

        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'title' => $map->title, 'revision' => 1]);
        $this->assertModelExists($map->root);
    }

    public function test_all_map_endpoints_require_authentication(): void
    {
        $map = MindMap::factory()->create();
        $this->getJson('/api/v1/mind-maps')->assertUnauthorized();
        $this->postJson('/api/v1/mind-maps', ['title' => 'Private'])->assertUnauthorized();
        $this->getJson('/api/v1/mind-maps/'.$map->id)->assertUnauthorized();
        $this->patchJson('/api/v1/mind-maps/'.$map->id, ['title' => 'Private', 'expected_revision' => 1])->assertUnauthorized();
        $this->deleteJson('/api/v1/mind-maps/'.$map->id, ['expected_revision' => 1])->assertUnauthorized();
    }

    public function test_stale_update_and_delete_return_409_and_preserve_data(): void
    {
        $map = MindMap::factory()->create(['revision' => 2]);
        $this->actingAs($map->user, 'web');

        $this->patchJson('/api/v1/mind-maps/'.$map->id, ['title' => 'Stale', 'expected_revision' => 1])->assertConflict();
        $this->deleteJson('/api/v1/mind-maps/'.$map->id, ['expected_revision' => 1])->assertConflict();

        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'title' => $map->title, 'revision' => 2]);
        $this->assertModelExists($map->root);
    }

    /** @return array<string, array{mixed}> */
    public static function invalidRevisions(): array
    {
        return ['missing' => [null], 'zero' => [0], 'negative' => [-1], 'fraction' => [1.5], 'string' => ['1'], 'boolean' => [true], 'array' => [[1]]];
    }

    #[DataProvider('invalidRevisions')]
    public function test_invalid_revisions_return_422_for_update_and_delete(mixed $revision): void
    {
        $map = MindMap::factory()->create();
        $this->actingAs($map->user, 'web');

        $this->patchJson('/api/v1/mind-maps/'.$map->id, ['title' => 'Bad revision', 'expected_revision' => $revision])
            ->assertUnprocessable()->assertJsonValidationErrors('expected_revision');
        $this->deleteJson('/api/v1/mind-maps/'.$map->id, ['expected_revision' => $revision])
            ->assertUnprocessable()->assertJsonValidationErrors('expected_revision');

        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 1]);
    }

    /** @return array<string, array{array<string, mixed>, string}> */
    public static function invalidMetadata(): array
    {
        return [
            'blank title' => [['title' => '  '], 'title'],
            'title type' => [['title' => ['Invalid']], 'title'],
            'long title' => [['title' => str_repeat('a', 256)], 'title'],
            'description type' => [['title' => 'Valid', 'description' => ['invalid']], 'description'],
            'long description' => [['title' => 'Valid', 'description' => str_repeat('a', 10001)], 'description'],
        ];
    }

    #[DataProvider('invalidMetadata')]
    public function test_invalid_metadata_returns_422_without_writes(array $data, string $field): void
    {
        $map = MindMap::factory()->create();
        $this->actingAs($map->user, 'web');

        $this->postJson('/api/v1/mind-maps', $data)->assertUnprocessable()->assertJsonValidationErrors($field);
        $this->patchJson('/api/v1/mind-maps/'.$map->id, [...$data, 'expected_revision' => 1])
            ->assertUnprocessable()->assertJsonValidationErrors($field);

        $this->assertDatabaseCount('mind_maps', 1);
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 1, 'title' => $map->title]);
    }

    public function test_empty_patch_and_excessive_pagination_are_rejected(): void
    {
        $map = MindMap::factory()->create();
        $this->actingAs($map->user, 'web');

        $this->patchJson('/api/v1/mind-maps/'.$map->id, ['expected_revision' => 1])->assertUnprocessable()
            ->assertJsonValidationErrors(['title' => 'Provide a title or description to update.']);
        $this->getJson('/api/v1/mind-maps?per_page=101&page=0')->assertUnprocessable()->assertJsonValidationErrors(['per_page', 'page']);
        $this->getJson('/api/v1/mind-maps/not-a-uuid')->assertNotFound();
    }

    public function test_root_failure_returns_500_and_rolls_back_map_creation(): void
    {
        $this->actingAs(User::factory()->create(), 'web');
        Event::listen('eloquent.creating: '.Node::class, static function (): never {
            throw new RuntimeException('Root creation failed');
        });

        try {
            $this->postJson('/api/v1/mind-maps', ['title' => 'Must roll back'])->assertStatus(500);
        } finally {
            Event::forget('eloquent.creating: '.Node::class);
        }

        $this->assertDatabaseCount('mind_maps', 0);
        $this->assertDatabaseCount('nodes', 0);
    }

    public function test_map_mutations_enforce_csrf_protection(): void
    {
        config(['sanctum.middleware.validate_csrf_token' => EnforceCsrfToken::class]);
        $map = MindMap::factory()->create();
        $this->actingAs($map->user, 'web');

        $this->postJson('/api/v1/mind-maps', ['title' => 'Blocked'])->assertStatus(419);
        $this->patchJson('/api/v1/mind-maps/'.$map->id, ['title' => 'Blocked', 'expected_revision' => 1])->assertStatus(419);
        $this->deleteJson('/api/v1/mind-maps/'.$map->id, ['expected_revision' => 1])->assertStatus(419);

        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 1, 'title' => $map->title]);
    }
}
