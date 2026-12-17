<?php

declare(strict_types=1);

namespace App\Http\Requests\Api\V1\Nodes;

use Illuminate\Validation\Validator;

final class UpdateNodeRequest extends NodeMutationRequest
{
    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        return [
            ...parent::rules(), ...$this->metadataRules(),
            'parent_id' => ['missing'], 'x' => ['missing'], 'y' => ['missing'],
        ];
    }

    /** @return list<\Closure(Validator): void> */
    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($this->only(['title', 'content', 'sort_order', 'style']) === []) {
                $validator->errors()->add('title', 'Provide at least one editable node field.');
            }
        }];
    }
}
