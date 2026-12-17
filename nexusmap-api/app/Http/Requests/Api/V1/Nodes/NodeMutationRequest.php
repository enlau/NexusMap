<?php

declare(strict_types=1);

namespace App\Http\Requests\Api\V1\Nodes;

use App\Rules\CanvasCoordinate;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

abstract class NodeMutationRequest extends FormRequest
{
    /** The actions authorize ownership against the locked map and scoped node. */
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        return [
            'expected_revision' => ['bail', 'required', 'integer:strict', 'min:1', 'max:'.(PHP_INT_MAX - 1)],
            'id' => ['missing'],
            'mind_map_id' => ['missing'],
        ];
    }

    /** @return array<string, array<int, mixed>> */
    protected function metadataRules(bool $creating = false): array
    {
        return [
            'title' => $creating ? ['bail', 'required', 'string', 'max:255'] : ['sometimes', 'bail', 'required', 'string', 'max:255'],
            'content' => ['sometimes', 'nullable', 'string', 'max:20000'],
            'sort_order' => ['sometimes', 'integer:strict', 'min:0', 'max:2147483647'],
            'style' => ['sometimes', 'array:color,shape,width,height'],
            'style.width' => ['sometimes', 'required', 'numeric', 'gt:0', new CanvasCoordinate],
            'style.height' => ['sometimes', 'required', 'numeric', 'gt:0', new CanvasCoordinate],
            'style.color' => ['sometimes', 'required', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'style.shape' => ['sometimes', 'required', 'string', Rule::in(['rectangle', 'rounded', 'ellipse'])],
        ];
    }
}
