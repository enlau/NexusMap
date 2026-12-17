<?php

declare(strict_types=1);

namespace App\Http\Requests\Api\V1\Nodes;

use App\Rules\CanvasCoordinate;

final class UpdatePositionsRequest extends NodeMutationRequest
{
    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        return [
            ...parent::rules(),
            'positions' => ['bail', 'required', 'array', 'list', 'min:1', 'max:'.config('nexusmap.max_position_batch')],
            'positions.*' => ['required', 'array:id,x,y'],
            'positions.*.id' => ['bail', 'required', 'string', 'uuid', 'distinct:ignore_case'],
            'positions.*.x' => ['bail', 'required', new CanvasCoordinate],
            'positions.*.y' => ['bail', 'required', new CanvasCoordinate],
        ];
    }
}
