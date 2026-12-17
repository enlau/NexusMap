<?php

declare(strict_types=1);

namespace Tests\Feature\Queries;

use App\Http\Resources\MindMapResource;
use App\Models\MindMap;
use App\Models\Node;
use App\Queries\MindMapSnapshotQuery;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use PDO;
use Tests\TestCase;

class MindMapSnapshotQueryTest extends TestCase
{
    use DatabaseMigrations;

    public function test_snapshot_and_serialization_use_one_query_as_the_canvas_grows(): void
    {
        $map = MindMap::factory()->create();
        $owner = $map->user;
        $query = $this->app->make(MindMapSnapshotQuery::class);

        foreach ([0, 100] as $childCount) {
            Node::factory()->count($childCount)->for($map)->create();
            DB::flushQueryLog();
            DB::enableQueryLog();

            try {
                $snapshot = $query->fetch($owner, $map->id);
                $data = (new MindMapResource($snapshot))->response()->getData(true);
                $this->assertCount(1, DB::getQueryLog());
                $this->assertCount($childCount + 1, $data['data']['nodes']);
            } finally {
                DB::disableQueryLog();
            }
        }
    }

    public function test_committing_a_concurrent_edit_cannot_mix_snapshot_revisions(): void
    {
        $map = MindMap::factory()->create(['title' => 'Before']);
        $owner = $map->user;
        $rootId = $map->root->id;
        $config = DB::connection()->getConfig();
        $writer = new PDO(
            sprintf('pgsql:host=%s;port=%s;dbname=%s', $config['host'], $config['port'], $config['database']),
            $config['username'], $config['password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION],
        );
        $committed = false;

        /** Commit immediately after the SELECT, before hydration or resource serialization. */
        DB::listen(static function (QueryExecuted $event) use ($writer, $map, $rootId, &$committed): void {
            if ($committed || ! str_starts_with($event->sql, 'select') || ! str_contains($event->sql, '"mind_maps"')) {
                return;
            }

            $committed = true;
            $writer->beginTransaction();

            try {
                $statement = $writer->prepare('UPDATE mind_maps SET title = ?, revision = 2 WHERE id = ?');
                $statement->execute(['After', $map->id]);
                $statement = $writer->prepare('UPDATE nodes SET x = 250, title = ? WHERE id = ?');
                $statement->execute(['After', $rootId]);
                $writer->commit();
            } catch (\Throwable $exception) {
                $writer->rollBack();
                throw $exception;
            }
        });

        $snapshot = $this->app->make(MindMapSnapshotQuery::class)->fetch($owner, $map->id);

        $this->assertTrue($committed);
        $this->assertSame(1, $snapshot->revision);
        $this->assertSame('Before', $snapshot->title);
        $this->assertSame('Before', $snapshot->nodes->sole()->title);
        $this->assertSame('0.000', $snapshot->nodes->sole()->x);
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 2, 'title' => 'After']);
        $this->assertDatabaseHas('nodes', ['id' => $rootId, 'x' => 250, 'title' => 'After']);
    }
}
