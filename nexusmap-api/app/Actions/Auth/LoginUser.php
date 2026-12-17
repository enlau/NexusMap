<?php

declare(strict_types=1);

namespace App\Actions\Auth;

use App\Models\User;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Contracts\Auth\Factory;
use Illuminate\Contracts\Session\Session;
use SensitiveParameter;

final class LoginUser
{
    public function __construct(private readonly Factory $auth) {}

    public function handle(string $email, #[SensitiveParameter] string $password, Session $session): User
    {
        $guard = $this->auth->guard('web');

        if (! $guard->attempt(['email' => $email, 'password' => $password])) {
            throw new AuthenticationException('Invalid email or password.');
        }

        $session->regenerate(true);

        /** @var User $user */
        $user = $guard->user();

        return $user;
    }
}
