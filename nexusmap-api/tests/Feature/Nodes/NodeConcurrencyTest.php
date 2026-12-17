<?php

declare(strict_types=1);

namespace Tests\Feature\Nodes;

use App\Actions\Nodes\ReparentNode;
use App\Models\MindMap;
use App\Models\Node;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\Process\Process;
use Tests\TestCase;

class NodeConcurrencyTest extends TestCase
{
    use DatabaseMigrations;

    public function test_competing_coordinate_batches_commit_one_whole_batch_and_return_one_409(): void
    {
        $a = Node::factory()->create();
        $map = $a->mindMap;
        $b = Node::factory()->for($map)->create();
        $jobs = [
            [['id' => $a->id, 'x' => 20, 'y' => 21], ['id' => $b->id, 'x' => 20, 'y' => 21]],
            [['id' => $a->id, 'x' => 40, 'y' => 41], ['id' => $b->id, 'x' => 40, 'y' => 41]],
        ];

        $results = $this->race('positions', $map, $jobs);
        $winner = $results[0]['status'] === 200 ? 0 : 1;
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 2]);
        foreach ($jobs[$winner] as $position) {
            $this->assertDatabaseHas('nodes', $position);
        }
    }

    public function test_reciprocal_reparenting_cannot_create_a_cycle_under_concurrent_writes(): void
    {
        $a = Node::factory()->create();
        $map = $a->mindMap;
        $b = Node::factory()->for($map)->create();
        $jobs = [['node' => $a->id, 'parent' => $b->id], ['node' => $b->id, 'parent' => $a->id]];

        $results = $this->race('reparent', $map, $jobs);
        $winner = $results[0]['status'] === 200 ? 0 : 1;
        $loser = 1 - $winner;

        $this->assertDatabaseHas('nodes', ['id' => $jobs[$winner]['node'], 'parent_id' => $jobs[$winner]['parent']]);
        $this->assertDatabaseHas('nodes', ['id' => $jobs[$loser]['node'], 'parent_id' => $map->root->id]);

        try {
            $this->app->make(ReparentNode::class)->handle($map->user, $map->id, 2, $jobs[$loser]['node'], $jobs[$loser]['parent']);
            $this->fail('Retrying with the new revision must still reject the cycle.');
        } catch (ValidationException $exception) {
            $this->assertSame(422, $exception->status);
            $this->assertArrayHasKey('parent_id', $exception->errors());
        }
        $this->assertDatabaseHas('mind_maps', ['id' => $map->id, 'revision' => 2]);
    }

    /**
     * Hold the map lock until both independent processes are actually waiting for it.
     * Polling pg_stat_activity establishes the collision without relying on sleep timing.
     *
     * @param  list<array<mixed>>  $jobs
     * @return list<array{status: int, revision: int}>
     */
    private function race(string $operation, MindMap $map, array $jobs): array
    {
        $owner = $map->user;
        $config = DB::connection()->getConfig();
        $names = ['node_race_'.bin2hex(random_bytes(5)), 'node_race_'.bin2hex(random_bytes(5))];
        $workers = [];
        $environment = [
            'APP_ENV' => 'testing', 'DB_CONNECTION' => 'pgsql', 'DB_URL' => '',
            'DB_HOST' => $config['host'], 'DB_PORT' => (string) $config['port'],
            'DB_DATABASE' => $config['database'], 'DB_USERNAME' => $config['username'],
            'DB_PASSWORD' => $config['password'] ?? '', 'CACHE_STORE' => 'array', 'SESSION_DRIVER' => 'array',
        ];

        try {
            DB::beginTransaction();
            try {
                MindMap::query()->whereKey($map->id)->lockForUpdate()->firstOrFail();
                foreach ($jobs as $index => $payload) {
                    $worker = new Process([
                        PHP_BINARY, base_path('tests/Fixtures/NodeMutationWorker.php'), $operation,
                        (string) $owner->id, $map->id, json_encode($payload, JSON_THROW_ON_ERROR), $names[$index],
                    ], base_path(), $environment, timeout: 25);
                    $worker->start();
                    $workers[] = $worker;
                }

                $deadline = microtime(true) + 10;
                do {
                    DB::select('SELECT pg_stat_clear_snapshot()');
                    $waiting = (int) DB::selectOne(
                        "SELECT count(*) AS waiting FROM pg_stat_activity WHERE application_name IN (?, ?) AND wait_event_type = 'Lock'",
                        $names,
                    )->waiting;
                    if ($waiting === 2) {
                        break;
                    }
                    usleep(10000);
                } while (microtime(true) < $deadline);

                $this->assertSame(2, $waiting, 'Both workers must contend for the map lock. '.implode(' ', array_map(static fn (Process $worker): string => $worker->getErrorOutput(), $workers)));
            } finally {
                DB::rollBack();
            }

            $results = [];
            foreach ($workers as $worker) {
                $worker->wait();
                $this->assertTrue($worker->isSuccessful(), $worker->getErrorOutput());
                $results[] = json_decode($worker->getOutput(), true, 512, JSON_THROW_ON_ERROR);
            }
            $statuses = array_column($results, 'status');
            sort($statuses);
            $this->assertSame([200, 409], $statuses);
            $this->assertSame([2, 2], array_column($results, 'revision'));

            return $results;
        } finally {
            foreach ($workers as $worker) {
                if ($worker->isRunning()) {
                    $worker->stop();
                }
            }
        }
    }
}
