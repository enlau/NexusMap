<?php

declare(strict_types=1);

namespace App\Http\Requests\Api\V1\MindMaps;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

final class UpdateMindMapRequest extends FormRequest
{
    /** Ownership is authorized on the locked map inside UpdateMindMap. */
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'expected_revision' => ['bail', 'required', 'integer:strict', 'min:1', 'max:'.(PHP_INT_MAX - 1)],
            'title' => ['sometimes', 'bail', 'required', 'string', 'max:255'],
            'description' => ['sometimes', 'nullable', 'string', 'max:10000'],
        ];
    }

    /** @return list<\Closure(Validator): void> */
    public function after(): array
    {
        return [function (Validator $validator): void {
            if (! $this->exists('title') && ! $this->exists('description')) {
                $validator->errors()->add('title', 'Provide a title or description to update.');
            }
        }];
    }
}
