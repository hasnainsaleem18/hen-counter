<?php

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

use function Pest\Laravel\get;
use function Pest\Laravel\getJson;
use function Pest\Laravel\post;
use function Pest\Laravel\withHeaders;

test('health says ok and starts no session', function () {
    getJson('/api/health')->assertOk()->assertExactJson(['ok' => true])->assertCookieMissing('hen_counter_session');

    expect(DB::table('sessions')->count())->toBe(0);
});

test('health says so when the database does not answer', function () {
    config(['database.connections.gone' => ['host' => '127.0.0.1', 'port' => 1] + config('database.connections.pgsql')]);
    DB::setDefaultConnection('gone');

    $answer = getJson('/api/health');

    DB::setDefaultConnection('pgsql');
    $answer->assertStatus(503)->assertExactJson(['ok' => false]);
});

test('config says whether email can be sent', function (bool $on) {
    config(['mail.on' => $on]);

    getJson('/api/config')->assertOk()->assertExactJson(['mail' => $on]);
})->with([true, false]);

test('there is nothing outside /api, and every answer is JSON', function (string $path) {
    get($path)->assertNotFound()->assertExactJson(['message' => 'Not found.']);
})->with(['/', '/up', '/login', '/sanctum/csrf-cookie', '/storage/x', '/api', '/api/nothing']);

test('the sign-in cookie route is under /api', function () {
    get('/api/sanctum/csrf-cookie')->assertNoContent()->assertCookie('XSRF-TOKEN')->assertCookie('hen_counter_session');
});

test('another website is not let in', function () {
    withHeaders(['Origin' => 'https://elsewhere.example.org', 'Access-Control-Request-Method' => 'POST'])
        ->options('/api/login')->assertHeaderMissing('Access-Control-Allow-Origin');

    withHeaders(['Origin' => 'https://elsewhere.example.org'])
        ->get('/api/health')->assertHeaderMissing('Access-Control-Allow-Origin');
});

test('signed out is 401 in JSON, also when the caller did not ask for JSON', function (string $method, string $path) {
    $this->call($method, $path)->assertUnauthorized()->assertExactJson(['message' => 'Sign in first.']);
})->with([
    ['GET', '/api/me'],
    ['POST', '/api/logout'],
    ['POST', '/api/sheds'],
    ['PATCH', '/api/sheds/0198f3a4-0000-7000-8000-000000000001'],
    ['POST', '/api/sheds/0198f3a4-0000-7000-8000-000000000001/sync'],
    ['GET', '/api/sheds/0198f3a4-0000-7000-8000-000000000001/people'],
    ['PATCH', '/api/sheds/0198f3a4-0000-7000-8000-000000000001/people/0198f3a4-0000-7000-8000-000000000002'],
    ['DELETE', '/api/sheds/0198f3a4-0000-7000-8000-000000000001/people/0198f3a4-0000-7000-8000-000000000002'],
    ['POST', '/api/sheds/0198f3a4-0000-7000-8000-000000000001/invites'],
    ['POST', '/api/invites/some-token/accept'],
]);

test('a made-up sign-in token is not a way in', function () {
    withHeaders(['Authorization' => 'Bearer 1|abc'])->get('/api/me')->assertUnauthorized();
});

test('wrong input is 422 in JSON with a message a person can read', function () {
    post('/api/register', ['name' => 'Sara'])->assertStatus(422)->assertExactJson([
        'message' => 'Type your email address.',
        'errors' => [
            'email' => ['Type your email address.'],
            'password' => ['Choose a password.'],
        ],
    ]);
});

test('an unexpected problem tells the outside nothing', function () {
    Route::get('/api/broken', fn () => throw new RuntimeException('secret detail'));

    getJson('/api/broken')->assertStatus(500)->assertExactJson(['message' => 'Server Error']);
});

test('the log of a database error has no personal details', function () {
    expect(fn () => DB::table('nothing')->where('email', 'sara@example.com')->get())
        ->toThrow(fn (QueryException $e) => expect($e->getMessage())->toContain('from "nothing"')->not->toContain('sara@example.com'));
});
