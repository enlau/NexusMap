<?php

declare(strict_types=1);

namespace App\Actions\Auth;

use Illuminate\Contracts\Auth\Factory;
use Illuminate\Contracts\Session\Session;

final class LogoutUser
{
    public function __construct(private readonly Factory $auth) {}

    public function handle(Session $session): void
    {
        $this->auth->guard('web')->logout();
        $session->invalidate();
        $session->regenerateToken();
    }
}
