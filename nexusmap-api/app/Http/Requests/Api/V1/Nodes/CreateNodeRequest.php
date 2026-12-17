<?php

declare(strict_types=1);

namespace App\Http\Requests\Api\V1\Nodes;

use App\Rules\CanvasCoordinate;

final class CreateNodeRequest extends NodeMutationRequest
{
    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        return [
            ...parent::rules(),
            ...$this->metadataRules(creating: true),
            'parent_id' => ['bail', 'required', 'string', 'uuid'],
            'x' => ['sometimes', 'required', new CanvasCoordinate],
            'y' => ['sometimes', 'required', new CanvasCoordinate],
        ];
    }
}
