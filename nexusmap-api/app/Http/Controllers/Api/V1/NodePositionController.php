<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Actions\Nodes\UpdateNodePositions;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Nodes\UpdatePositionsRequest;
use App\Http\Resources\NodeResource;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

final class NodePositionController extends Controller
{
    public function update(UpdatePositionsRequest $request, string $map, UpdateNodePositions $positions): AnonymousResourceCollection
    {
        $data = $request->validated();
        $result = $positions->handle($request->user(), $map, $data['expected_revision'], $data['positions']);

        return NodeResource::collection($result->nodes)->additional(['meta' => ['revision' => $result->revision]]);
    }
}
