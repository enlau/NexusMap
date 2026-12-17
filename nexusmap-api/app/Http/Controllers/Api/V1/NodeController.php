<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Actions\Nodes\CreateNode;
use App\Actions\Nodes\DeleteNodeSubtree;
use App\Actions\Nodes\UpdateNode;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Nodes\CreateNodeRequest;
use App\Http\Requests\Api\V1\Nodes\DeleteNodeRequest;
use App\Http\Requests\Api\V1\Nodes\UpdateNodeRequest;
use App\Http\Resources\NodeResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;

final class NodeController extends Controller
{
    public function store(CreateNodeRequest $request, string $map, CreateNode $create): JsonResponse
    {
        $data = $request->validated();
        $result = $create->handle($request->user(), $map, $data['expected_revision'], $data['parent_id'], $data);

        return (new NodeResource($result->nodes->sole()))
            ->additional(['meta' => ['revision' => $result->revision]])->response()->setStatusCode(201);
    }

    public function update(UpdateNodeRequest $request, string $map, string $node, UpdateNode $update): NodeResource
    {
        $data = $request->validated();
        $result = $update->handle($request->user(), $map, $data['expected_revision'], $node, $data);

        return (new NodeResource($result->nodes->sole()))->additional(['meta' => ['revision' => $result->revision]]);
    }

    public function destroy(DeleteNodeRequest $request, string $map, string $node, DeleteNodeSubtree $delete): Response
    {
        $result = $delete->handle($request->user(), $map, $request->integer('expected_revision'), $node);

        return response()->noContent()->header('X-Map-Revision', (string) $result->revision);
    }
}
