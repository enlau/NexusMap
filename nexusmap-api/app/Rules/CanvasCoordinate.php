<?php

declare(strict_types=1);

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

final class CanvasCoordinate implements ValidationRule
{
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if ((! is_int($value) && ! is_float($value)) || ! is_finite((float) $value) || abs($value) > 1000000) {
            $fail('The :attribute must be a finite JSON number between -1000000 and 1000000.');
        }
    }
}
