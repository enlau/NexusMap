<?php

declare(strict_types=1);

namespace App\Actions\Auth;

use App\Models\User;
use Illuminate\Contracts\Auth\Factory;
use Illuminate\Contracts\Session\Session;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use SensitiveParameter;

final class RegisterUser
{
    public function __construct(private readonly Factory $auth) {}

    public function handle(string $name, string $email, #[SensitiveParameter] string $password, Session $session): User
    {
        try {
            $user = DB::transaction(fn (): User => User::query()->create([
                'name' => $name,
                'email' => $email,
                'password' => $password,
            ]));
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['email' => 'The email has already been taken.']);
        }

        $this->auth->guard('web')->login($user);
        $session->regenerate(true);

        return $user;
    }
}
