<?php

declare(strict_types=1);

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Fixtures\EnforceCsrfToken;
use Tests\TestCase;

class AuthenticationTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const string FRONTEND = 'http://localhost:5173';

    private const string PASSWORD = 'NexusMap-2026!';

    /** @var array<string, string> */
    private array $cookieJar = [];

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'session.driver' => 'database',
            'session.secure' => false,
            'session.domain' => null,
            'sanctum.middleware.validate_csrf_token' => EnforceCsrfToken::class,
        ]);
    }

    public function test_registration_hashes_password_rotates_session_and_authenticates_subsequent_requests(): void
    {
        $csrf = $this->browser('GET', '/sanctum/csrf-cookie')->assertNoContent();
        $anonymousId = $csrf->getCookie(config('session.cookie'))->getValue();
        $oldCsrf = $csrf->getCookie('XSRF-TOKEN')->getValue();

        $response = $this->browser('POST', '/api/v1/auth/register', [
            ...$this->registration(),
            'email' => '  ALICE@Example.COM  ',
            'email_verified_at' => '2026-01-01',
            'id' => 999999,
        ])->assertCreated();

        $user = User::query()->sole();
        $response->assertExactJson(['data' => [
            'id' => $user->id,
            'name' => 'Alice',
            'email' => 'alice@example.com',
            'email_verified_at' => null,
        ]]);
        $this->assertTrue(Hash::check(self::PASSWORD, $user->password));
        $this->assertNotSame(self::PASSWORD, $user->password);
        $this->assertNotSame(999999, $user->id);
        $this->assertNotSame($anonymousId, $response->getCookie(config('session.cookie'))->getValue());
        $this->assertNotSame($oldCsrf, $response->getCookie('XSRF-TOKEN')->getValue());
        $this->assertDatabaseMissing('sessions', ['id' => $anonymousId]);
        $this->browser('GET', '/api/v1/auth/me')->assertOk()->assertJsonPath('data.id', $user->id);
    }

    public function test_login_accepts_normalized_email_and_rotates_the_session(): void
    {
        $user = User::factory()->create(['email' => 'Alice@Example.com', 'password' => self::PASSWORD]);
        $csrf = $this->browser('GET', '/sanctum/csrf-cookie');
        $anonymousId = $csrf->getCookie(config('session.cookie'))->getValue();

        $login = $this->browser('POST', '/api/v1/auth/login', [
            'email' => ' ALICE@EXAMPLE.COM ',
            'password' => self::PASSWORD,
        ])->assertOk()->assertJsonPath('data.id', $user->id);

        $this->assertNotSame($anonymousId, $login->getCookie(config('session.cookie'))->getValue());
        $this->assertNotSame($csrf->getCookie('XSRF-TOKEN')->getValue(), $login->getCookie('XSRF-TOKEN')->getValue());
        $this->assertDatabaseMissing('sessions', ['id' => $anonymousId]);
        $this->browser('GET', '/api/v1/auth/me')->assertOk()->assertJsonPath('data.email', 'alice@example.com');
    }

    public function test_logout_invalidates_the_session_and_old_cookies_cannot_authenticate(): void
    {
        $this->browser('GET', '/sanctum/csrf-cookie');
        $registered = $this->browser('POST', '/api/v1/auth/register', $this->registration())->assertCreated();
        $sessionId = $registered->getCookie(config('session.cookie'))->getValue();
        $oldCookies = $this->cookieJar;

        $logout = $this->browser('POST', '/api/v1/auth/logout')->assertNoContent();

        $this->assertDatabaseMissing('sessions', ['id' => $sessionId]);
        $this->assertNotSame($sessionId, $logout->getCookie(config('session.cookie'))->getValue());
        $this->assertNotSame($registered->getCookie('XSRF-TOKEN')->getValue(), $logout->getCookie('XSRF-TOKEN')->getValue());
        $this->browser('GET', '/api/v1/auth/me')->assertUnauthorized();
        $this->cookieJar = $oldCookies;
        $this->browser('GET', '/api/v1/auth/me')->assertUnauthorized();
    }

    public function test_unauthenticated_me_and_logout_return_401_json(): void
    {
        $this->browser('GET', '/api/v1/auth/me')->assertUnauthorized()->assertJsonPath('message', 'Unauthenticated.');
        $this->browser('GET', '/sanctum/csrf-cookie');
        $this->browser('POST', '/api/v1/auth/logout')->assertUnauthorized();
    }

    public function test_invalid_credentials_return_the_same_401_for_wrong_password_and_unknown_email(): void
    {
        User::factory()->create(['email' => 'alice@example.com', 'password' => self::PASSWORD]);
        $this->browser('GET', '/sanctum/csrf-cookie');

        $this->browser('POST', '/api/v1/auth/login', ['email' => 'alice@example.com', 'password' => 'Wrong-password!'])
            ->assertUnauthorized()->assertExactJson(['message' => 'Invalid email or password.']);
        $this->browser('POST', '/api/v1/auth/login', ['email' => 'missing@example.com', 'password' => self::PASSWORD])
            ->assertUnauthorized()->assertExactJson(['message' => 'Invalid email or password.']);
        $this->browser('GET', '/api/v1/auth/me')->assertUnauthorized();
    }

    public function test_duplicate_email_is_rejected_after_normalization(): void
    {
        User::factory()->create(['email' => 'alice@example.com']);
        $this->browser('GET', '/sanctum/csrf-cookie');

        $this->browser('POST', '/api/v1/auth/register', [...$this->registration(), 'email' => ' ALICE@example.com '])
            ->assertUnprocessable()->assertJsonValidationErrors(['email' => 'The email has already been taken.']);

        $this->assertDatabaseCount('users', 1);
    }

    /** @return array<string, array{array<string, mixed>, string, string}> */
    public static function invalidRegistrations(): array
    {
        return [
            'missing name' => [['name' => null], 'name', 'The name field is required.'],
            'name type' => [['name' => ['Alice']], 'name', 'The name field must be a string.'],
            'long name' => [['name' => str_repeat('a', 256)], 'name', 'The name field must not be greater than 255 characters.'],
            'email type' => [['email' => ['alice@example.com']], 'email', 'The email field must be a string.'],
            'email format' => [['email' => 'invalid'], 'email', 'The email field must be a valid email address.'],
            'missing email' => [['email' => null], 'email', 'The email field is required.'],
            'password type' => [['password' => 12345], 'password', 'The password field must be a string.'],
            'missing password' => [['password' => null], 'password', 'The password field is required.'],
            'short password' => [['password' => 'Ab1!'], 'password', 'The password field must be at least 12 characters.'],
            'no mixed case' => [['password' => 'lowercase-123!'], 'password', 'The password field must contain at least one uppercase and one lowercase letter.'],
            'no number' => [['password' => 'LongPassword!!!'], 'password', 'The password field must contain at least one number.'],
            'no symbol' => [['password' => 'LongPassword123'], 'password', 'The password field must contain at least one symbol.'],
            'confirmation mismatch' => [['password_confirmation' => 'Different123!'], 'password', 'The password field confirmation does not match.'],
            'multibyte truncation' => [['password' => 'Aa1!'.str_repeat('é', 35)], 'password', 'The password must not exceed 72 bytes.'],
            'null byte' => [['password' => "LongPassword1!\0"], 'password', 'The password must not contain null bytes.'],
        ];
    }

    #[DataProvider('invalidRegistrations')]
    public function test_invalid_registration_returns_422_without_creating_an_account(array $overrides, string $field, string $message): void
    {
        $this->browser('GET', '/sanctum/csrf-cookie');

        $this->browser('POST', '/api/v1/auth/register', [...$this->registration(), ...$overrides])
            ->assertUnprocessable()->assertJsonValidationErrors([$field => $message]);

        $this->assertDatabaseCount('users', 0);
    }

    public function test_login_requires_string_credentials_and_valid_email_format(): void
    {
        $this->browser('GET', '/sanctum/csrf-cookie');
        $this->browser('POST', '/api/v1/auth/login', ['email' => 'invalid', 'password' => ['bad']])
            ->assertUnprocessable()->assertJsonValidationErrors([
                'email' => 'The email field must be a valid email address.',
                'password' => 'The password field must be a string.',
            ]);
    }

    /** @return array<string, array{string}> */
    public static function mutationEndpoints(): array
    {
        return ['registration' => ['register'], 'login' => ['login'], 'logout' => ['logout']];
    }

    #[DataProvider('mutationEndpoints')]
    public function test_mutation_without_csrf_returns_419_and_preserves_session(string $endpoint): void
    {
        $this->browser('GET', '/sanctum/csrf-cookie');
        $this->browser('POST', '/api/v1/auth/register', $this->registration())->assertCreated();

        $this->browser('POST', '/api/v1/auth/'.$endpoint, $this->registration(), csrf: false)->assertStatus(419);

        $this->assertDatabaseCount('users', 1);
        $this->browser('GET', '/api/v1/auth/me')->assertOk();
    }

    public function test_invalid_csrf_token_returns_419(): void
    {
        $this->browser('GET', '/sanctum/csrf-cookie');
        $this->cookieJar['XSRF-TOKEN'] = 'tampered';

        $this->browser('POST', '/api/v1/auth/register', $this->registration())->assertStatus(419);

        $this->assertDatabaseCount('users', 0);
    }

    public function test_untrusted_and_missing_origins_cannot_use_cookie_authentication(): void
    {
        $this->browser('GET', '/sanctum/csrf-cookie');
        $this->browser('POST', '/api/v1/auth/register', $this->registration())->assertCreated();

        $this->browser('GET', '/api/v1/auth/me', origin: 'http://localhost:5173.attacker.example')
            ->assertUnauthorized()->assertHeader('Access-Control-Allow-Origin', self::FRONTEND);
        $this->browser('POST', '/api/v1/auth/login', $this->registration(), origin: '')
            ->assertUnauthorized();
    }

    public function test_bearer_tokens_do_not_enable_an_alternative_login_path(): void
    {
        $this->getJson('/api/v1/auth/me', [
            'Origin' => self::FRONTEND,
            'Authorization' => 'Bearer 1|not-a-session',
        ])->assertUnauthorized();
    }

    public function test_cors_allows_credentials_only_for_the_configured_origin(): void
    {
        $this->call('OPTIONS', '/api/v1/auth/login', server: [
            'HTTP_ORIGIN' => self::FRONTEND,
            'HTTP_ACCESS_CONTROL_REQUEST_METHOD' => 'POST',
            'HTTP_ACCESS_CONTROL_REQUEST_HEADERS' => 'content-type,x-xsrf-token',
        ])->assertNoContent()
            ->assertHeader('Access-Control-Allow-Origin', self::FRONTEND)
            ->assertHeader('Access-Control-Allow-Credentials', 'true');

        $this->call('OPTIONS', '/api/v1/auth/login', server: [
            'HTTP_ORIGIN' => 'https://attacker.example',
            'HTTP_ACCESS_CONTROL_REQUEST_METHOD' => 'POST',
        ])->assertHeader('Access-Control-Allow-Origin', self::FRONTEND);
    }

    public function test_secure_session_cookie_flags_and_no_store_responses(): void
    {
        config(['session.secure' => true]);
        $csrf = $this->browser('GET', '/sanctum/csrf-cookie')->assertNoContent();
        $cookie = $csrf->getCookie(config('session.cookie'), false);

        $this->assertTrue($cookie->isHttpOnly());
        $this->assertTrue($cookie->isSecure());
        $this->assertSame('lax', $cookie->getSameSite());
        $this->assertFalse($csrf->getCookie('XSRF-TOKEN', false)->isHttpOnly());
        $this->browser('POST', '/api/v1/auth/register', $this->registration())
            ->assertCreated()->assertHeader('Cache-Control', 'no-store, private');
    }

    public function test_login_throttle_uses_normalized_email_and_returns_429(): void
    {
        $this->browser('GET', '/sanctum/csrf-cookie');

        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->browser('POST', '/api/v1/auth/login', ['email' => 'alice@example.com', 'password' => self::PASSWORD])
                ->assertUnauthorized();
        }

        $this->browser('POST', '/api/v1/auth/login', ['email' => 'ALICE@example.com', 'password' => self::PASSWORD])
            ->assertTooManyRequests()->assertHeader('Retry-After');
        $this->browser('GET', '/api/v1/auth/me')->assertUnauthorized();
    }

    public function test_registration_throttle_returns_429(): void
    {
        $this->browser('GET', '/sanctum/csrf-cookie');

        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->browser('POST', '/api/v1/auth/register')->assertUnprocessable();
        }

        $this->browser('POST', '/api/v1/auth/register')->assertTooManyRequests()->assertHeader('Retry-After');
        $this->assertDatabaseCount('users', 0);
    }

    /** @return array{name: string, email: string, password: string, password_confirmation: string} */
    private function registration(): array
    {
        return ['name' => 'Alice', 'email' => 'alice@example.com', 'password' => self::PASSWORD, 'password_confirmation' => self::PASSWORD];
    }

    /**
     * Start a fresh guard and session store on each request so cached authentication
     * cannot hide invalid cookies. Transport actual encrypted response cookies.
     *
     * @param  array<string, mixed>  $data
     */
    private function browser(string $method, string $uri, array $data = [], bool $csrf = true, string $origin = self::FRONTEND): TestResponse
    {
        $this->app['auth']->forgetGuards();
        $this->app['auth']->shouldUse('web');
        $this->app['session']->forgetDrivers();
        $this->app->forgetInstance('session.store');

        $server = ['HTTP_ACCEPT' => 'application/json', 'CONTENT_TYPE' => 'application/json'];

        if ($origin !== '') {
            $server['HTTP_ORIGIN'] = $origin;
        }

        if ($csrf && isset($this->cookieJar['XSRF-TOKEN'])) {
            $server['HTTP_X_XSRF_TOKEN'] = $this->cookieJar['XSRF-TOKEN'];
        }

        $response = $this->call($method, $uri, [], $this->cookieJar, [], $server, json_encode($data, JSON_THROW_ON_ERROR));

        foreach ($response->headers->getCookies() as $cookie) {
            $this->cookieJar[$cookie->getName()] = $cookie->getValue();
        }

        return $response;
    }
}
