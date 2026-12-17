<?php

declare(strict_types=1);

namespace App\Http\Requests\Api\V1\MindMaps;

use Illuminate\Foundation\Http\FormRequest;

final class DeleteMindMapRequest extends FormRequest
{
    /** Ownership is authorized on the locked map inside DeleteMindMap. */
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return ['expected_revision' => ['bail', 'required', 'integer:strict', 'min:1']];
    }
}
