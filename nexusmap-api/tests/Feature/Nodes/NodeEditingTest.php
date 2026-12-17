<?php

declare(strict_types=1);

namespace Tests\Feature\Nodes;

use App\Models\MindMap;
use App\Models\Node;
use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Fixtures\EnforceCsrfToken;
use Tests\TestCase;

class NodeEditingTest extends TestCase
{
    use LazilyRefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withHeader('Origin', 'http://localhost:5173');
    }

    public function test_creates_a_child_with_validated_content_style_and_coordinates(): void
    {
        $map = MindMap::factory()->create();
        $this->actingAs($map->user, 'web');

        $response = $this->postJson($this->base($map).'/nodes', [
            'expected_revision' => 1, 'parent_id' => $map->root->id, 'title' => 'Idea',
            'content' => 'Notes', 'x' => -25.125, 'y' => 90.4567, 'sort_order' => 4,
            'style' => ['color' => '#123abc', 'shape' => 'ellipse', 'width' => 220, 'height' => 310.5],
        ])->assertCreated()->assertJsonPath('meta.revision', 2)->assertJsonPath('data.parent_id', $map->root->id);

        $this->assertDatabaseHas('nodes', ['id' => $response->json('data.id'), 'mind_map_id' => $map->id, 'title' => 'Idea', 'x' => -25.125, 'y' => 90.457]);
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 2]);
        $this->assertSame(90.457, $response->json('data.y'));
        $response->assertJsonPath('data.style.width', 220)->assertJsonPath('data.style.height', 310.5);
        $this->patchJson($this->base($map).'/nodes/'.$response->json('data.id'), [
            'expected_revision' => 2, 'style' => ['width' => 220, 'height' => 420.125],
        ])->assertOk()->assertJsonPath('meta.revision', 3)->assertJsonPath('data.style.height', 420.125);
    }

    public function test_updates_content_and_order_and_can_clear_style_and_notes(): void
    {
        $node = Node::factory()->create(['content' => 'Old notes', 'style' => (object) ['color' => '#123456']]);
        $map = $node->mindMap;
        $this->actingAs($map->user, 'web');

        $response = $this->patchJson($this->base($map).'/nodes/'.$node->id, [
            'expected_revision' => 1, 'title' => 'Renamed', 'content' => null, 'style' => (object) [], 'sort_order' => 9,
        ])->assertOk()->assertJsonPath('meta.revision', 2)->assertJsonPath('data.sort_order', 9);

        $this->assertStringContainsString('"style":{}', $response->getContent());
        $this->assertDatabaseHas('nodes', ['id' => $node->id, 'parent_id' => $node->parent_id, 'content' => null, 'title' => 'Renamed']);
    }

    public function test_reparenting_preserves_branch_coordinates_and_descendants(): void
    {
        $node = Node::factory()->create(['x' => -14.125, 'y' => 40]);
        $map = $node->mindMap;
        $descendant = Node::factory()->for($map)->create(['parent_id' => $node->id, 'x' => 10]);
        $parent = Node::factory()->for($map)->create();
        $this->actingAs($map->user, 'web');

        $this->patchJson($this->base($map).'/nodes/'.$node->id.'/parent', [
            'expected_revision' => 1, 'parent_id' => $parent->id,
        ])->assertOk()->assertJsonPath('meta.revision', 2)->assertJsonPath('data.x', -14.125);

        $this->assertDatabaseHas('nodes', ['id' => $node->id, 'parent_id' => $parent->id, 'x' => -14.125, 'y' => 40]);
        $this->assertDatabaseHas('nodes', ['id' => $descendant->id, 'parent_id' => $node->id, 'x' => 10]);
    }

    public function test_rejects_self_parenting_and_cycles_through_deep_descendants(): void
    {
        $branch = Node::factory()->create();
        $map = $branch->mindMap;
        $tail = $branch;

        for ($level = 0; $level < 70; $level++) {
            $tail = Node::factory()->for($map)->create(['parent_id' => $tail->id]);
        }

        $this->actingAs($map->user, 'web');

        foreach ([$branch->id, $tail->id] as $parentId) {
            $this->patchJson($this->base($map).'/nodes/'.$branch->id.'/parent', [
                'expected_revision' => 1, 'parent_id' => $parentId,
            ])->assertUnprocessable()->assertJsonValidationErrors('parent_id');
        }

        $this->assertDatabaseHas('nodes', ['id' => $branch->id, 'parent_id' => $map->root->id]);
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 1]);
    }

    public function test_ancestor_traversal_terminates_on_an_existing_corrupt_cycle(): void
    {
        $a = Node::factory()->create();
        $map = $a->mindMap;
        $b = Node::factory()->for($map)->create(['parent_id' => $a->id]);
        DB::table('nodes')->where('id', $a->id)->update(['parent_id' => $b->id]);
        $this->actingAs($map->user, 'web');

        $this->postJson($this->base($map).'/nodes', [
            'expected_revision' => 1, 'title' => 'Blocked', 'parent_id' => $b->id,
        ])->assertUnprocessable()->assertJsonValidationErrors('parent_id');

        $this->assertDatabaseCount('nodes', 3);
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 1]);
    }

    public function test_root_cannot_be_deleted_or_reparented(): void
    {
        $child = Node::factory()->create();
        $map = $child->mindMap;
        $this->actingAs($map->user, 'web');

        $this->patchJson($this->base($map).'/nodes/'.$map->root->id.'/parent', ['expected_revision' => 1, 'parent_id' => $child->id])
            ->assertUnprocessable()->assertJsonValidationErrors('parent_id');
        $this->deleteJson($this->base($map).'/nodes/'.$map->root->id, ['expected_revision' => 1])
            ->assertUnprocessable()->assertJsonValidationErrors('node');

        $this->assertModelExists($map->root);
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 1]);
    }

    public function test_reparenting_checks_the_entire_subtree_height(): void
    {
        config(['nexusmap.max_tree_levels' => 4]);
        $branch = Node::factory()->create();
        $map = $branch->mindMap;
        Node::factory()->for($map)->create(['parent_id' => $branch->id]);
        $target = Node::factory()->for($map)->create();
        $deepTarget = Node::factory()->for($map)->create(['parent_id' => $target->id]);
        $this->actingAs($map->user, 'web');

        $this->patchJson($this->base($map).'/nodes/'.$branch->id.'/parent', ['expected_revision' => 1, 'parent_id' => $deepTarget->id])
            ->assertUnprocessable()->assertJsonValidationErrors('parent_id');
        $this->patchJson($this->base($map).'/nodes/'.$branch->id.'/parent', ['expected_revision' => 1, 'parent_id' => $target->id])
            ->assertOk()->assertJsonPath('meta.revision', 2);
    }

    public function test_creation_enforces_node_count_and_depth_limits_under_the_lock(): void
    {
        config(['nexusmap.max_tree_levels' => 3, 'nexusmap.max_nodes_per_map' => 4]);
        $child = Node::factory()->create();
        $map = $child->mindMap;
        $this->actingAs($map->user, 'web');

        $created = $this->postJson($this->base($map).'/nodes', ['expected_revision' => 1, 'parent_id' => $child->id, 'title' => 'Level three'])
            ->assertCreated();
        $this->postJson($this->base($map).'/nodes', ['expected_revision' => 2, 'parent_id' => $created->json('data.id'), 'title' => 'Too deep'])
            ->assertUnprocessable();
        $this->postJson($this->base($map).'/nodes', ['expected_revision' => 2, 'parent_id' => $map->root->id, 'title' => 'Last allowed'])
            ->assertCreated();
        $this->postJson($this->base($map).'/nodes', ['expected_revision' => 3, 'parent_id' => $map->root->id, 'title' => 'Too many'])
            ->assertUnprocessable();
        $this->assertDatabaseCount('nodes', 4);
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 3]);
    }

    public function test_position_batch_updates_every_node_atomically_and_revision_once(): void
    {
        $this->travelTo(now()->startOfSecond());
        $child = Node::factory()->create();
        $map = $child->mindMap;
        $this->travel(1)->minute();
        $this->actingAs($map->user, 'web');

        $this->patchJson($this->base($map).'/node-positions', ['expected_revision' => 1, 'positions' => [
            ['id' => strtoupper($child->id), 'x' => -50.125, 'y' => 20],
            ['id' => $map->root->id, 'x' => 1000000, 'y' => -1000000],
        ]])->assertOk()->assertJsonCount(2, 'data')->assertJsonPath('meta.revision', 2);

        $this->assertDatabaseHas('nodes', ['id' => $child->id, 'x' => -50.125, 'y' => 20, 'parent_id' => $map->root->id]);
        $this->assertDatabaseHas('nodes', ['id' => $map->root->id, 'x' => 1000000, 'y' => -1000000]);
        $this->assertTrue($child->fresh()->updated_at->equalTo(now()));
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 2]);
    }

    public function test_cross_map_parent_ids_and_mixed_position_batches_are_rejected(): void
    {
        $child = Node::factory()->create();
        $map = $child->mindMap;
        $other = MindMap::factory()->for($map->user)->create();
        $this->actingAs($map->user, 'web');

        $this->postJson($this->base($map).'/nodes', ['expected_revision' => 1, 'title' => 'Injected', 'parent_id' => $other->root->id])
            ->assertUnprocessable()->assertJsonValidationErrors('parent_id');
        $this->patchJson($this->base($map).'/nodes/'.$child->id.'/parent', ['expected_revision' => 1, 'parent_id' => $other->root->id])
            ->assertUnprocessable()->assertJsonValidationErrors('parent_id');
        $this->patchJson($this->base($map).'/node-positions', ['expected_revision' => 1, 'positions' => [
            ['id' => $child->id, 'x' => 99, 'y' => 99], ['id' => $other->root->id, 'x' => 99, 'y' => 99],
        ]])->assertUnprocessable()->assertJsonValidationErrors('positions');

        $this->assertDatabaseHas('nodes', ['id' => $child->id, 'x' => 0, 'y' => 0]);
        $this->assertDatabaseHas('nodes', ['id' => $other->root->id, 'x' => 0, 'y' => 0]);
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 1]);
    }

    public function test_rejects_duplicate_ids_unknown_ids_and_oversized_batches(): void
    {
        config(['nexusmap.max_position_batch' => 2]);
        $map = MindMap::factory()->create();
        $this->actingAs($map->user, 'web');
        $position = ['id' => $map->root->id, 'x' => 10, 'y' => 20];

        $this->patchJson($this->base($map).'/node-positions', ['expected_revision' => 1, 'positions' => [$position, [...$position, 'id' => strtoupper($map->root->id)]]])
            ->assertUnprocessable()->assertJsonValidationErrors('positions.0.id');
        $this->patchJson($this->base($map).'/node-positions', ['expected_revision' => 1, 'positions' => [[...$position, 'id' => (string) Str::uuid()]]])
            ->assertUnprocessable()->assertJsonValidationErrors('positions');
        $this->patchJson($this->base($map).'/node-positions', ['expected_revision' => 1, 'positions' => [$position, $position, $position]])
            ->assertUnprocessable()->assertJsonValidationErrors('positions');
        $this->patchJson($this->base($map).'/node-positions', ['expected_revision' => 1, 'positions' => []])->assertUnprocessable();
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 1]);
    }

    /** @return array<string, array{mixed}> */
    public static function invalidCoordinates(): array
    {
        return ['numeric string' => ['1.25'], 'boolean' => [true], 'null' => [null], 'array' => [[1]], 'high' => [1000000.001], 'low' => [-1000000.001], 'not a number' => ['NaN']];
    }

    #[DataProvider('invalidCoordinates')]
    public function test_invalid_coordinate_rolls_back_the_entire_batch(mixed $value): void
    {
        $child = Node::factory()->create();
        $map = $child->mindMap;
        $this->actingAs($map->user, 'web');

        $this->patchJson($this->base($map).'/node-positions', ['expected_revision' => 1, 'positions' => [
            ['id' => $child->id, 'x' => 42, 'y' => 42], ['id' => $map->root->id, 'x' => $value, 'y' => 5],
        ]])->assertUnprocessable()->assertJsonValidationErrors('positions.1.x');

        $this->assertDatabaseHas('nodes', ['id' => $child->id, 'x' => 0, 'y' => 0]);
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 1]);
    }

    public function test_deletes_all_descendants_in_one_recursive_statement_and_preserves_other_branches(): void
    {
        $branch = Node::factory()->create();
        $map = $branch->mindMap;
        $tail = $branch;
        for ($level = 0; $level < 15; $level++) {
            $tail = Node::factory()->for($map)->create(['parent_id' => $tail->id]);
        }
        $sibling = Node::factory()->for($map)->create();
        $other = MindMap::factory()->create();
        $this->actingAs($map->user, 'web');
        DB::flushQueryLog();
        DB::enableQueryLog();

        try {
            $this->deleteJson($this->base($map).'/nodes/'.$branch->id, ['expected_revision' => 1])->assertNoContent()->assertHeader('X-Map-Revision', '2');
            $deletes = array_filter(DB::getQueryLog(), static fn (array $query): bool => str_contains($query['query'], 'DELETE FROM nodes'));
            $this->assertCount(1, $deletes);
            $this->assertStringContainsString('WITH RECURSIVE', array_values($deletes)[0]['query']);
        } finally {
            DB::disableQueryLog();
        }

        $this->assertModelMissing($branch);
        $this->assertModelMissing($tail);
        $this->assertSame(2, $map->nodes()->count());
        $this->assertModelExists($sibling);
        $this->assertModelExists($other->root);
    }

    /** @return array<string, array{string}> */
    public static function operations(): array
    {
        return ['create' => ['create'], 'update' => ['update'], 'reparent' => ['reparent'], 'positions' => ['positions'], 'delete' => ['delete']];
    }

    #[DataProvider('operations')]
    public function test_stale_writes_return_409_without_changing_the_tree(string $operation): void
    {
        $node = Node::factory()->create();
        $map = $node->mindMap;
        $map->revision = 2;
        $map->save();
        $this->actingAs($map->user, 'web');
        $before = $map->nodes()->orderBy('id')->get()->toJson();

        $this->mutate($operation, $map, $node)->assertConflict();

        $this->assertSame($before, $map->nodes()->orderBy('id')->get()->toJson());
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 2]);
    }

    #[DataProvider('operations')]
    public function test_other_owners_cannot_mutate_the_map(string $operation): void
    {
        $node = Node::factory()->create();
        $map = $node->mindMap;
        $this->actingAs(User::factory()->create(), 'web');

        $this->mutate($operation, $map, $node)->assertNotFound();
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 1]);
    }

    #[DataProvider('operations')]
    public function test_revision_save_failure_rolls_back_all_node_writes(string $operation): void
    {
        $node = Node::factory()->create();
        $map = $node->mindMap;
        $this->actingAs($map->user, 'web');
        $before = $map->nodes()->orderBy('id')->get()->toJson();
        Event::listen('eloquent.updating: '.MindMap::class, static fn (): bool => false);

        try {
            $this->mutate($operation, $map, $node)->assertStatus(500);
        } finally {
            Event::forget('eloquent.updating: '.MindMap::class);
        }

        $this->assertSame($before, $map->nodes()->orderBy('id')->get()->toJson());
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 1]);
    }

    public function test_node_ids_are_scoped_to_the_map_even_for_the_same_owner(): void
    {
        $map = MindMap::factory()->create();
        $other = MindMap::factory()->for($map->user)->create();
        $foreign = Node::factory()->for($other)->create();
        $this->actingAs($map->user, 'web');

        foreach (['update', 'reparent', 'delete'] as $operation) {
            $this->mutate($operation, $map, $foreign)->assertNotFound();
        }
        $this->assertModelExists($foreign);
    }

    public function test_all_node_routes_require_authentication_and_csrf(): void
    {
        $node = Node::factory()->create();
        $map = $node->mindMap;
        foreach (array_keys(self::operations()) as $operation) {
            $this->mutate($operation, $map, $node)->assertUnauthorized();
        }
        $this->actingAs($map->user, 'web');
        config(['sanctum.middleware.validate_csrf_token' => EnforceCsrfToken::class]);
        foreach (array_keys(self::operations()) as $operation) {
            $this->mutate($operation, $map, $node)->assertStatus(419);
        }
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 1]);
    }

    public function test_rejects_immutable_fields_unsafe_style_and_empty_updates(): void
    {
        $node = Node::factory()->create();
        $map = $node->mindMap;
        $this->actingAs($map->user, 'web');

        $this->patchJson($this->base($map).'/nodes/'.$node->id, [
            'expected_revision' => 1, 'title' => 'Rejected', 'parent_id' => null, 'mind_map_id' => $map->id,
            'style' => ['script' => 'bad'], 'x' => 5,
        ])->assertUnprocessable()->assertJsonValidationErrors(['parent_id', 'mind_map_id', 'style', 'x']);
        $this->patchJson($this->base($map).'/nodes/'.$node->id, ['expected_revision' => 1])
            ->assertUnprocessable()->assertJsonValidationErrors('title');
        $this->patchJson($this->base($map).'/nodes/'.$node->id, ['expected_revision' => '1', 'title' => 'Bad'])
            ->assertUnprocessable()->assertJsonValidationErrors('expected_revision');
    }

    /** @return array<string, array{array<string, mixed>, string}> */
    public static function invalidMetadata(): array
    {
        return [
            'missing title' => [['title' => null], 'title'],
            'title type' => [['title' => ['invalid']], 'title'],
            'long title' => [['title' => str_repeat('a', 256)], 'title'],
            'notes type' => [['content' => ['invalid']], 'content'],
            'negative order' => [['sort_order' => -1], 'sort_order'],
            'order overflow' => [['sort_order' => 2147483648], 'sort_order'],
            'unsafe color' => [['style' => ['color' => 'url(javascript:bad)']], 'style.color'],
            'zero width' => [['style' => ['width' => 0]], 'style.width'],
            'negative height' => [['style' => ['height' => -1]], 'style.height'],
            'string dimension' => [['style' => ['height' => '220']], 'style.height'],
            'huge dimension' => [['style' => ['width' => 1000001]], 'style.width'],
            'unknown shape' => [['style' => ['shape' => 'script']], 'style.shape'],
        ];
    }

    #[DataProvider('invalidMetadata')]
    public function test_create_and_update_reject_invalid_node_metadata(array $attributes, string $field): void
    {
        $node = Node::factory()->create();
        $map = $node->mindMap;
        $this->actingAs($map->user, 'web');

        $this->postJson($this->base($map).'/nodes', [
            'expected_revision' => 1, 'parent_id' => $map->root->id, 'title' => 'Valid', ...$attributes,
        ])->assertUnprocessable()->assertJsonValidationErrors($field);
        $this->patchJson($this->base($map).'/nodes/'.$node->id, [
            'expected_revision' => 1, ...$attributes,
        ])->assertUnprocessable()->assertJsonValidationErrors($field);

        $this->assertDatabaseCount('nodes', 2);
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 1]);
    }

    public function test_full_500_node_batch_uses_one_update_statement_and_501_is_rejected(): void
    {
        $map = MindMap::factory()->create();
        $nodes = Node::factory()->count(500)->for($map)->create(['parent_id' => $map->root->id]);
        $positions = $nodes->map(static fn (Node $node): array => ['id' => $node->id, 'x' => 125.5, 'y' => -17.75])->all();
        $this->actingAs($map->user, 'web');
        DB::flushQueryLog();
        DB::enableQueryLog();

        try {
            $this->patchJson($this->base($map).'/node-positions', ['expected_revision' => 1, 'positions' => $positions])
                ->assertOk()->assertJsonCount(500, 'data')->assertJsonPath('meta.revision', 2);
            $updates = array_filter(DB::getQueryLog(), static fn (array $query): bool => str_contains($query['query'], 'UPDATE nodes AS n'));
            $this->assertCount(1, $updates);
        } finally {
            DB::disableQueryLog();
        }

        $this->assertSame(500, $map->nodes()->where('x', 125.5)->where('y', -17.75)->count());
        $positions[] = ['id' => $map->root->id, 'x' => 1, 'y' => 1];
        $this->patchJson($this->base($map).'/node-positions', ['expected_revision' => 2, 'positions' => $positions])
            ->assertUnprocessable()->assertJsonValidationErrors('positions');
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 2]);
        $this->assertDatabaseHas('nodes', ['id' => $map->root->id, 'x' => 0, 'y' => 0]);
    }

    private function base(MindMap $map): string
    {
        return '/api/v1/mind-maps/'.$map->id;
    }

    private function mutate(string $operation, MindMap $map, Node $node): TestResponse
    {
        $base = $this->base($map);

        return match ($operation) {
            'create' => $this->postJson($base.'/nodes', ['expected_revision' => 1, 'title' => 'Created', 'parent_id' => $map->root->id]),
            'update' => $this->patchJson($base.'/nodes/'.$node->id, ['expected_revision' => 1, 'title' => 'Updated']),
            'reparent' => $this->patchJson($base.'/nodes/'.$node->id.'/parent', ['expected_revision' => 1, 'parent_id' => $map->root->id]),
            'positions' => $this->patchJson($base.'/node-positions', ['expected_revision' => 1, 'positions' => [['id' => $node->id, 'x' => 20, 'y' => 30], ['id' => $map->root->id, 'x' => 40, 'y' => 50]]]),
            'delete' => $this->deleteJson($base.'/nodes/'.$node->id, ['expected_revision' => 1]),
        };
    }
}
