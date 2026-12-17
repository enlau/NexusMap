<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Actions\MindMaps\CreateMindMap;
use App\Actions\MindMaps\DeleteMindMap;
use App\Actions\MindMaps\UpdateMindMap;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\MindMaps\DeleteMindMapRequest;
use App\Http\Requests\Api\V1\MindMaps\IndexMindMapRequest;
use App\Http\Requests\Api\V1\MindMaps\StoreMindMapRequest;
use App\Http\Requests\Api\V1\MindMaps\UpdateMindMapRequest;
use App\Http\Resources\MindMapResource;
use App\Queries\MindMapSnapshotQuery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;

final class MindMapController extends Controller
{
    public function index(IndexMindMapRequest $request): AnonymousResourceCollection
    {
        $maps = $request->user()->mindMaps()
            ->orderByDesc('updated_at')->orderByDesc('id')
            ->paginate($request->integer('per_page', 20))
            ->appends($request->safe()->only(['per_page']));

        return MindMapResource::collection($maps);
    }

    public function store(StoreMindMapRequest $request, CreateMindMap $create): JsonResponse
    {
        $data = $request->validated();
        $map = $create->handle($request->user(), $data['title'], $data['description'] ?? null);

        return (new MindMapResource($map))->response()->setStatusCode(201);
    }

    public function show(Request $request, string $map, MindMapSnapshotQuery $snapshot): MindMapResource
    {
        return new MindMapResource($snapshot->fetch($request->user(), $map));
    }

    public function update(UpdateMindMapRequest $request, string $map, UpdateMindMap $update): MindMapResource
    {
        $updated = $update->handle(
            $request->user(), $map, $request->integer('expected_revision'), $request->safe()->only(['title', 'description']),
        );

        return new MindMapResource($updated);
    }

    public function destroy(DeleteMindMapRequest $request, string $map, DeleteMindMap $delete): Response
    {
        $delete->handle($request->user(), $map, $request->integer('expected_revision'));

        return response()->noContent();
    }
}
