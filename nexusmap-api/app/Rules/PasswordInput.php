<?php

declare(strict_types=1);

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/** Prevent bcrypt truncation and invalid null-byte input. */
final class PasswordInput implements ValidationRule
{
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (is_string($value) && strlen($value) > 72) {
            $fail('The :attribute must not exceed 72 bytes.');
        }

        if (is_string($value) && str_contains($value, "\0")) {
            $fail('The :attribute must not contain null bytes.');
        }
    }
}
