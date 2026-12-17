<?php

declare(strict_types=1);

namespace Tests\Fixtures;

use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;

/** Exercise the real middleware without Laravel's automatic test bypass. */
final class EnforceCsrfToken extends ValidateCsrfToken
{
    protected function runningUnitTests(): bool
    {
        return false;
    }
}
