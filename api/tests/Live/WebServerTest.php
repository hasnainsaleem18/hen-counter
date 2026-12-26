<?php

use App\Models\User;
use Database\Factories\UserFactory;
use Tests\Support\Browser;

/** Laravel does not check the XSRF token inside its own tests, so this asks a running server. */
test('a form on another website cannot do anything', function (array $headers, int $status) {
    $user = User::factory()->create();
    $browser = Browser::of($user);

    $answer = $browser->send('POST', '/api/sheds', ['id' => '0198f3a4-0000-7000-8000-000000000001', 'name' => 'Back shed'], $headers)->wait();

    expect($answer->getStatusCode())->toBe($status)->and($user->sheds()->count())->toBe($status === 201 ? 1 : 0);
})->with([
    'no token' => [[], 419],
    'a wrong token' => [['X-XSRF-TOKEN' => 'x'], 419],
    'another website' => [['Sec-Fetch-Site' => 'cross-site'], 419],
    'a neighbour on the same platform' => [['Sec-Fetch-Site' => 'same-site'], 419],
    'the app itself, as new browsers say it' => [['Sec-Fetch-Site' => 'same-origin'], 201],
]);

test('from the first cookie to signing out, as the web app does it', function () {
    $user = User::factory()->create();
    $browser = new Browser;
    $status = fn (string $method, string $path, array $body = []): int => $browser->send($method, $path, $body)->wait()->getStatusCode();

    expect($status('GET', '/api/me'))->toBe(401)
        ->and($status('GET', '/api/sanctum/csrf-cookie'))->toBe(204)
        ->and($status('POST', '/api/login', ['email' => $user->email, 'password' => UserFactory::PASSWORD]))->toBe(200)
        ->and($status('GET', '/api/me'))->toBe(200)
        ->and($status('POST', '/api/logout'))->toBe(204)
        ->and($status('GET', '/api/me'))->toBe(401);
});

test('the web server does not say what it is made of', function () {
    $headers = (new Browser)->send('GET', '/api/health')->wait()->getHeaders();

    expect($headers)->not->toHaveKeys(['Server', 'X-Powered-By'])
        ->and($headers['X-Content-Type-Options'])->toBe(['nosniff']);
});

test('a request that is far too large is stopped', function () {
    $answer = Browser::of(User::factory()->create())
        ->send('POST', '/api/sheds', ['id' => '0198f3a4-0000-7000-8000-000000000001', 'name' => str_repeat('a', 1_100_000)])->wait();

    expect($answer->getStatusCode())->toBe(413);
});
