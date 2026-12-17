<?php

declare(strict_types=1);

use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Laravel\Sanctum\Http\Middleware\AuthenticateSession;

$origins = explode(',', env('CORS_ALLOWED_ORIGINS', env('FRONTEND_URL', 'http://localhost:5173')));
$origins[] = env('APP_URL', 'http://localhost:8000');
$domains = array_map(static function (string $origin): string {
    $host = parse_url(trim($origin), PHP_URL_HOST);
    $port = parse_url(trim($origin), PHP_URL_PORT);

    return $host ? $host.($port ? ':'.$port : '') : '';
}, $origins);

return [
    'stateful' => array_values(array_filter(array_map(
        'trim',
        explode(',', env('SANCTUM_STATEFUL_DOMAINS', implode(',', array_unique($domains)))),
    ))),
    'guard' => ['web'],
    'expiration' => null,
    'token_prefix' => '',
    'middleware' => [
        'authenticate_session' => AuthenticateSession::class,
        'encrypt_cookies' => EncryptCookies::class,
        'validate_csrf_token' => ValidateCsrfToken::class,
    ],
];
