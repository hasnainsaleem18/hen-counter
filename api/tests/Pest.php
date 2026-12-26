<?php

use App\Models\Shed;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTruncation;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Session;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\Support\LiveServer;
use Tests\TestCase;

use function Pest\Laravel\postJson;

pest()->extend(TestCase::class)->use(RefreshDatabase::class)->in('Feature');

// These talk to a running server, which only sees what is really saved. So nothing is rolled back, but emptied.
pest()->extend(TestCase::class)->use(DatabaseTruncation::class)
    ->beforeAll(fn () => LiveServer::start())
    ->afterEach(fn () => $this->truncateTablesForAllConnections())
    ->afterAll(fn () => LiveServer::stop())
    ->in('Live');

const DAY_IN_MS = 86_400_000;

function nowMs(): int
{
    return now()->getTimestampMs();
}

/**
 * What a record says, the way the phone sends it.
 *
 * @param  array<string, mixed>  $over
 * @return array<string, mixed>
 */
function eggs(int $n = 2, array $over = []): array
{
    return [...['kind' => 'eggs', 'n' => $n, 'by_hand' => 0, 'day' => '2026-12-26', 'at' => 1_798_291_076_000], ...$over];
}

/**
 * @param  array<string, mixed>|null  $data
 * @param  array<string, mixed>  $over
 * @return array<string, mixed>
 */
function put(?array $data = null, array $over = []): array
{
    return [...[
        'id' => (string) Str::uuid(),
        'record' => (string) Str::uuid(),
        'action' => 'put',
        'at' => 1_798_291_076_000,
        'undoes' => null,
        'data' => $data ?? eggs(),
    ], ...$over];
}

/**
 * @param  array<string, mixed>  $over
 * @return array<string, mixed>
 */
function del(string $record, array $over = []): array
{
    return put(null, [...['record' => $record, 'action' => 'delete', 'data' => null], ...$over]);
}

/**
 * @param  list<mixed>  $changes
 * @return TestResponse<JsonResponse>
 */
function sync(Shed $shed, array $changes = [], int $cursor = 0): TestResponse
{
    return postJson("/api/sheds/{$shed->id}/sync", ['cursor' => $cursor, 'changes' => $changes]);
}

/**
 * One browser with its own cookie, as it is after the request before has ended. Without this the test keeps the session
 * and the signed-in person in memory, so a session that is gone from the database would still seem to work.
 */
function browser(?string $session = null): TestCase
{
    Auth::forgetGuards();
    Session::forgetDrivers();
    app()->forgetInstance('auth.driver');
    app()->forgetInstance('session.store');
    $test = test();
    assert($test instanceof TestCase);

    return $test->withCredentials()->withCookie('hen_counter_session', (string) $session);
}

function shedOf(User $owner): Shed
{
    return Shed::factory()->ownedBy($owner)->create();
}
