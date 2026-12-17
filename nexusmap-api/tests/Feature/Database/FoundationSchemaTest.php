<?php

declare(strict_types=1);

namespace Tests\Feature\Database;

use App\Models\MindMap;
use App\Models\Node;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class FoundationSchemaTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_maps_and_nodes_preserve_relationships_and_coordinate_precision(): void
    {
        $map = MindMap::factory()->create();
        $child = Node::factory()->for($map)->create(['x' => -123.456, 'y' => 999.999]);
        $child->refresh();

        $this->assertTrue($map->user->mindMaps()->firstOrFail()->is($map));
        $this->assertTrue($child->mindMap->is($map));
        $this->assertTrue($child->parent->is($map->root));
        $this->assertTrue($map->root->children()->firstOrFail()->is($child));
        $this->assertSame('-123.456', $child->x);
        $this->assertSame('999.999', $child->y);
        $this->assertSame('{}', json_encode($child->style));
        $this->assertSame(1, $map->revision);
    }

    public function test_rejects_parents_from_another_map(): void
    {
        $map = MindMap::factory()->create();
        $otherMap = MindMap::factory()->create();

        $this->expectException(QueryException::class);
        $this->expectExceptionMessage('nodes_parent_same_map_fk');

        Node::factory()->for($map)->create(['parent_id' => $otherMap->root->id]);
    }

    public function test_rejects_a_second_root(): void
    {
        $map = MindMap::factory()->create();

        $this->expectException(QueryException::class);
        $this->expectExceptionMessage('nodes_one_root_per_map');

        Node::factory()->for($map)->root()->create();
    }

    public function test_rejects_self_parenting(): void
    {
        $node = Node::factory()->create();
        $node->parent_id = $node->id;

        $this->expectException(QueryException::class);
        $this->expectExceptionMessage('nodes_not_self_parent');

        $node->save();
    }

    /** @return array<string, array{string, mixed, string}> */
    public static function invalidNodeValues(): array
    {
        return [
            'negative ordering' => ['sort_order', -1, 'nodes_sort_order_nonnegative'],
            'x above bound' => ['x', 1000000.001, 'nodes_coordinate_bounds'],
            'y below bound' => ['y', -1000000.001, 'nodes_coordinate_bounds'],
            'not a number' => ['x', 'NaN', 'nodes_coordinate_bounds'],
            'array style' => ['style', '[]', 'nodes_style_object'],
        ];
    }

    #[DataProvider('invalidNodeValues')]
    public function test_rejects_invalid_node_values(string $column, mixed $value, string $constraint): void
    {
        $node = Node::factory()->create();

        $this->expectException(QueryException::class);
        $this->expectExceptionMessage($constraint);

        DB::table('nodes')->where('id', $node->id)->update([$column => $value]);
    }

    public function test_rejects_nonpositive_revisions(): void
    {
        $map = MindMap::factory()->create();

        $this->expectException(QueryException::class);
        $this->expectExceptionMessage('mind_maps_revision_positive');

        DB::table('mind_maps')->where('id', $map->id)->update(['revision' => 0]);
    }

    public function test_cannot_delete_a_parent_while_children_remain(): void
    {
        $node = Node::factory()->create();

        $this->expectException(QueryException::class);
        $this->expectExceptionMessage('nodes_parent_same_map_fk');

        $node->parent->delete();
    }

    public function test_deleting_a_map_removes_its_entire_tree_only(): void
    {
        $map = MindMap::factory()->create();
        $child = Node::factory()->for($map)->create();
        Node::factory()->for($map)->create(['parent_id' => $child->id]);
        $otherMap = MindMap::factory()->create();

        $map->delete();

        $this->assertModelMissing($map);
        $this->assertDatabaseMissing('nodes', ['mind_map_id' => $map->id]);
        $this->assertModelExists($otherMap->root);
    }

    public function test_cannot_delete_an_owner_with_maps(): void
    {
        $map = MindMap::factory()->create();

        $this->expectException(QueryException::class);
        $this->expectExceptionMessage('mind_maps_user_id_foreign');

        $map->user->delete();
    }

    public function test_mass_assignment_cannot_replace_map_ownership_or_tree_identity(): void
    {
        $map = MindMap::factory()->create();
        $node = $map->root;

        $map->fill(['user_id' => 999, 'revision' => 99, 'id' => 'changed']);
        $node->fill(['mind_map_id' => 'changed', 'parent_id' => 'changed', 'id' => 'changed']);

        $this->assertFalse($map->isDirty());
        $this->assertFalse($node->isDirty());
    }
}
