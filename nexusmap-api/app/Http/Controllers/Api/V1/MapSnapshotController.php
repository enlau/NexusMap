<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Actions\MindMaps\SaveSnapshot;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\MindMaps\SaveSnapshotRequest;
use Illuminate\Http\JsonResponse;

final class MapSnapshotController extends Controller
{
    public function __invoke(SaveSnapshotRequest $request, string $map, SaveSnapshot $save): JsonResponse
    {
        $saved = $save->handle($request->user(), $map, $request->integer('expected_revision'), $request->validated('nodes'));

        return response()->json(['data' => ['id' => $saved->id, 'revision' => $saved->revision]]);
    }
}
