<?php

declare(strict_types=1);

namespace Tests\Feature\Actions\Auth;

use App\Actions\Auth\RegisterUser;
use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class RegisterUserTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_database_duplicate_after_validation_becomes_a_validation_error(): void
    {
        $existing = User::factory()->create(['email' => 'alice@example.com']);

        try {
            $this->app->make(RegisterUser::class)->handle(
                'Another Alice', 'ALICE@example.com', 'NexusMap-2026!', $this->app['session']->driver(),
            );
            $this->fail('Expected duplicate email rejection.');
        } catch (ValidationException $exception) {
            $this->assertSame(['email' => ['The email has already been taken.']], $exception->errors());
        }

        $this->assertDatabaseCount('users', 1);
        $this->assertModelExists($existing);
        $this->assertGuest('web');
    }
}
