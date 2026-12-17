<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Actions\Nodes\ReparentNode;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Nodes\ReparentNodeRequest;
use App\Http\Resources\NodeResource;

final class NodeParentController extends Controller
{
    public function update(ReparentNodeRequest $request, string $map, string $node, ReparentNode $reparent): NodeResource
    {
        $data = $request->validated();
        $result = $reparent->handle($request->user(), $map, $data['expected_revision'], $node, $data['parent_id']);

        return (new NodeResource($result->nodes->sole()))->additional(['meta' => ['revision' => $result->revision]]);
    }
}
