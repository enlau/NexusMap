<?php

declare(strict_types=1);

namespace App\Exceptions;

use Illuminate\Contracts\Debug\ShouldntReport;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

final class RevisionConflictException extends ConflictHttpException implements ShouldntReport
{
    public function __construct(
        public readonly int $expectedRevision,
        public readonly int $actualRevision,
    ) {
        parent::__construct('The map has changed. Reload it before retrying your changes.');
    }
}
