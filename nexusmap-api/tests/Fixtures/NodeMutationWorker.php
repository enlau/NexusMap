<?php

declare(strict_types=1);

use App\Actions\Nodes\ReparentNode;
use App\Actions\Nodes\UpdateNodePositions;
use App\Exceptions\RevisionConflictException;
use App\Models\User;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (! $app->environment('testing')) {
    throw new RuntimeException('This worker may only run in the testing environment.');
}

try {
    DB::selectOne("SELECT set_config('application_name', ?, false)", [$argv[5]]);
    DB::statement("SET lock_timeout = '15s'");
    $owner = User::query()->findOrFail((int) $argv[2]);
    $payload = json_decode($argv[4], true, 512, JSON_THROW_ON_ERROR);
    $result = match ($argv[1]) {
        'positions' => $app->make(UpdateNodePositions::class)->handle($owner, $argv[3], 1, $payload),
        'reparent' => $app->make(ReparentNode::class)->handle($owner, $argv[3], 1, $payload['node'], $payload['parent']),
    };
    echo json_encode(['status' => 200, 'revision' => $result->revision], JSON_THROW_ON_ERROR);
} catch (RevisionConflictException $exception) {
    echo json_encode(['status' => $exception->getStatusCode(), 'revision' => $exception->actualRevision], JSON_THROW_ON_ERROR);
} catch (Throwable $exception) {
    fwrite(STDERR, $exception::class.': '.$exception->getMessage());
    exit(1);
}
