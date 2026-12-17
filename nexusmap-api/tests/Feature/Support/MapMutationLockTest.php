<?php

declare(strict_types=1);

namespace Tests\Feature\Support;

use App\Models\MindMap;
use App\Support\MapMutation;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use PDO;
use PDOException;
use Tests\TestCase;

class MapMutationLockTest extends TestCase
{
    use DatabaseMigrations;

    public function test_blocks_competing_writers_until_the_mutation_commits(): void
    {
        $map = MindMap::factory()->create();
        $config = DB::connection()->getConfig();
        $competitor = new PDO(
            sprintf('pgsql:host=%s;port=%s;dbname=%s', $config['host'], $config['port'], $config['database']),
            $config['username'],
            $config['password'],
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION],
        );

        (new MapMutation)->run($map->user, $map->id, 1, function (MindMap $locked) use ($competitor): void {
            $competitor->beginTransaction();

            try {
                $statement = $competitor->prepare('SELECT revision FROM mind_maps WHERE id = ? FOR UPDATE NOWAIT');
                $statement->execute([$locked->id]);
                $this->fail('A competing writer acquired the locked map.');
            } catch (PDOException $exception) {
                $this->assertSame('55P03', $exception->getCode());
            } finally {
                $competitor->rollBack();
            }

            $locked->title = 'Committed edit';
        });

        $competitor->beginTransaction();

        try {
            $statement = $competitor->prepare('SELECT revision FROM mind_maps WHERE id = ? FOR UPDATE NOWAIT');
            $statement->execute([$map->id]);
            $this->assertSame(2, $statement->fetchColumn());
        } finally {
            $competitor->rollBack();
        }
    }
}
