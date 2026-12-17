<?php

declare(strict_types=1);

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void {}

    public function boot(): void
    {
        /** This API currently authenticates first-party sessions only. */
        Sanctum::getAccessTokenFromRequestUsing(static fn (Request $request): ?string => null);

        RateLimiter::for('auth-login', static function (Request $request): array {
            $email = $request->input('email');
            $normalizedEmail = is_string($email) ? Str::lower(trim($email)) : '';

            return [
                Limit::perMinute(30)->by('login-ip:'.$request->ip()),
                Limit::perMinute(5)->by('login-account:'.hash('sha256', $normalizedEmail.'|'.$request->ip())),
            ];
        });

        RateLimiter::for('auth-register', static fn (Request $request): Limit => Limit::perMinute(5)->by('register:'.$request->ip()));
    }
}
