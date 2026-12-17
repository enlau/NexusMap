<?php

declare(strict_types=1);

namespace App\Http\Requests\Api\V1\MindMaps;

use App\Rules\CanvasCoordinate;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class SaveSnapshotRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        return [
            'expected_revision' => ['bail', 'required', 'integer:strict', 'min:1', 'max:9007199254740990'],
            'nodes' => ['required', 'array', 'list', 'min:1', 'max:'.config('nexusmap.max_nodes_per_map')],
            'nodes.*' => ['required', 'array:id,parent_id,title,content,x,y,sort_order,style'],
            'nodes.*.id' => ['required', 'string', 'uuid', 'lowercase', 'distinct:strict'],
            'nodes.*.parent_id' => ['present', 'nullable', 'string', 'uuid', 'lowercase'],
            'nodes.*.title' => ['required', 'string', 'max:255'],
            'nodes.*.content' => ['present', 'nullable', 'string', 'max:20000'],
            'nodes.*.x' => ['required', new CanvasCoordinate],
            'nodes.*.y' => ['required', new CanvasCoordinate],
            'nodes.*.sort_order' => ['required', 'integer:strict', 'min:0', 'max:2147483647'],
            'nodes.*.style' => ['present', 'array:color,shape,width,height'],
            'nodes.*.style.width' => ['sometimes', 'required', 'numeric', 'gt:0', new CanvasCoordinate],
            'nodes.*.style.height' => ['sometimes', 'required', 'numeric', 'gt:0', new CanvasCoordinate],
            'nodes.*.style.color' => ['sometimes', 'required', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'nodes.*.style.shape' => ['sometimes', 'required', 'string', Rule::in(['rectangle', 'rounded', 'ellipse'])],
        ];
    }
}
