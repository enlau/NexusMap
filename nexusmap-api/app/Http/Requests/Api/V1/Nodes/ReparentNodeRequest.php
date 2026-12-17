<?php

declare(strict_types=1);

namespace App\Http\Requests\Api\V1\Nodes;

final class ReparentNodeRequest extends NodeMutationRequest
{
    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        return [...parent::rules(), 'parent_id' => ['bail', 'required', 'string', 'uuid']];
    }
}
