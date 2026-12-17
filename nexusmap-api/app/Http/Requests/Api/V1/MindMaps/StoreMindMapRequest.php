<?php

declare(strict_types=1);

namespace App\Http\Requests\Api\V1\MindMaps;

use App\Models\MindMap;
use Illuminate\Foundation\Http\FormRequest;

final class StoreMindMapRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', MindMap::class) ?? false;
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'title' => ['bail', 'required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:10000'],
        ];
    }
}
