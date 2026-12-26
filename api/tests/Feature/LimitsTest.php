<?php

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Sleep;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\postJson;
use function Pest\Laravel\travel;
use function Pest\Laravel\withHeaders;

beforeEach(fn () => Sleep::fake());

/** @param array<string, mixed> $body */
function from(string $address, string $path, array $body): int
{
    return withHeaders(['X-Forwarded-For' => $address])->postJson($path, $body)->status();
}

test('signing in: 5 a minute for each email and address', function () {
    $try = fn (string $address, string $email) => from($address, '/api/login', ['email' => $email, 'password' => 'wrong password']);

    foreach (range(1, 5) as $_) {
        expect($try('203.0.113.7', 'sara@example.com'))->toBe(422);
    }
    expect($try('203.0.113.7', 'sara@example.com'))->toBe(429)
        ->and($try('203.0.113.7', ' SARA@example.com'))->toBe(429)
        ->and($try('203.0.113.8', 'sara@example.com'))->toBe(422)
        ->and($try('203.0.113.7', 'ali@example.com'))->toBe(422);

    travel(61)->seconds();
    expect($try('203.0.113.7', 'sara@example.com'))->toBe(422);
});

test('being stopped comes with a message and the time to wait', function () {
    foreach (range(1, 5) as $_) {
        postJson('/api/login', ['email' => 'sara@example.com', 'password' => 'wrong password']);
    }

    postJson('/api/login', ['email' => 'sara@example.com', 'password' => 'wrong password'])
        ->assertStatus(429)
        ->assertHeader('Retry-After')
        ->assertExactJson(['message' => 'Too many tries. Wait a minute, then try again.']);
});

test('making accounts and forgotten passwords: 5 a minute for each address', function (string $path) {
    foreach (range(1, 5) as $i) {
        expect(from('203.0.113.7', $path, ['name' => 'Sara', 'email' => "sara{$i}@example.com", 'password' => 'x']))->not->toBe(429);
    }
    expect(from('203.0.113.7', $path, ['email' => 'sara6@example.com']))->toBe(429)
        ->and(from('203.0.113.8', $path, ['email' => 'sara6@example.com']))->not->toBe(429);
})->with(['/api/register', '/api/forgot-password']);

test('making accounts does not use up the tries for a forgotten password', function () {
    foreach (range(1, 6) as $_) {
        from('203.0.113.7', '/api/register', []);
    }

    expect(from('203.0.113.7', '/api/forgot-password', ['email' => 'sara@example.com']))->toBe(200);
});

test('an address that a visitor makes up is not believed', function () {
    foreach (range(1, 5) as $i) {
        from("198.51.100.{$i}, 203.0.113.7", '/api/register', []);
    }

    expect(from('198.51.100.6, 203.0.113.7', '/api/register', []))->toBe(429);
});

test('an email that is not text does not break the limit', function () {
    postJson('/api/login', ['email' => ['x'], 'password' => 'wrong password'])->assertStatus(422);
});

test('sync: 120 a minute for each person', function () {
    $sara = User::factory()->create();
    $shed = shedOf($sara);
    actingAs($sara);
    foreach (range(1, 120) as $_) {
        sync($shed)->assertOk();
    }

    sync($shed)->assertStatus(429);

    $ali = User::factory()->create();
    actingAs($ali);
    sync(shedOf($ali))->assertOk();
});

test('the limits are kept in the database, where every running copy of the server sees them', function () {
    postJson('/api/login', ['email' => 'sara@example.com', 'password' => 'wrong password']);

    expect(DB::table('cache')->count())->toBe(2);
});
