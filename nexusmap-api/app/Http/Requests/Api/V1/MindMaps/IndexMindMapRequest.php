<?php

declare(strict_types=1);

namespace App\Http\Requests\Api\V1\MindMaps;

use App\Models\MindMap;
use Illuminate\Foundation\Http\FormRequest;

final class IndexMindMapRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('viewAny', MindMap::class) ?? false;
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'page' => ['sometimes', 'integer', 'min:1', 'max:1000000'],
        ];
    }
}
