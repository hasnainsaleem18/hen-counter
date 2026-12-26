<?php

use App\Enums\Role;
use App\Models\Invite;
use App\Models\Shed;
use App\Models\User;
use GuzzleHttp\Promise\PromiseInterface;
use GuzzleHttp\Promise\Utils;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Psr\Http\Message\ResponseInterface;
use Tests\Support\Browser;

/**
 * Two requests at the same moment, each with its own connection to the database. To be sure that they really meet, this
 * test first takes the lock they need, waits until all of them stand in line for it, and then lets go.
 *
 * @param  Closure(): mixed  $hold  takes the lock
 * @param  list<Closure(): PromiseInterface>  $requests
 * @param  (Closure(): mixed)|null  $meanwhile  runs while they stand in line and is saved; without it the lock leaves no trace
 * @return list<ResponseInterface>
 */
function atTheSameMoment(Closure $hold, array $requests, ?Closure $meanwhile = null): array
{
    DB::beginTransaction();
    $hold();
    $answers = array_map(fn (Closure $send): PromiseInterface => $send(), $requests);

    $giveUp = microtime(true) + 20;
    do {
        Browser::tick();
        $waiting = DB::scalar('select count(distinct pid) from pg_locks where not granted');
    } while ($waiting < count($requests) && microtime(true) < $giveUp);
    expect($waiting)->toBe(count($requests));

    if ($meanwhile === null) {
        DB::rollBack();
    } else {
        $meanwhile();
        DB::commit();
    }

    return array_values(Utils::all($answers)->wait());
}

beforeEach(function () {
    $this->sara = User::factory()->create();
    $this->shed = shedOf($this->sara);
    $this->lockShed = fn () => Shed::whereKey($this->shed->id)->lockForUpdate()->first();
    $this->sync = fn (Browser $browser, array $changes): Closure => fn () => $browser->send(
        'POST', "/api/sheds/{$this->shed->id}/sync", ['cursor' => 0, 'changes' => $changes],
    );
});

test('the same batch twice', function () {
    $browser = Browser::of($this->sara);
    $batch = [$add = put(eggs(2)), put(eggs(5), ['record' => $add['record']]), put(eggs(3))];

    $answers = atTheSameMoment($this->lockShed, [($this->sync)($browser, $batch), ($this->sync)($browser, $batch)]);

    foreach ($answers as $answer) {
        expect($answer->getStatusCode())->toBe(200)
            ->and(Browser::json($answer))->toMatchArray(['applied' => array_column($batch, 'id'), 'refused' => [], 'cursor' => 3]);
    }
    expect(DB::table('records')->sum('n'))->toEqual(8)
        ->and(DB::table('changes')->orderBy('rev')->pluck('rev')->all())->toBe([1, 2, 3])
        ->and($this->shed->refresh()->rev)->toBe(3);
});

test('two phones that each add eggs', function () {
    $ali = User::factory()->create();
    $this->shed->people()->attach($ali, ['role' => Role::Editor]);

    $answers = atTheSameMoment($this->lockShed, [
        ($this->sync)(Browser::of($this->sara), [put(eggs(2)), put(eggs(1))]),
        ($this->sync)(Browser::of($ali), [put(eggs(5)), put(eggs(4))]),
    ]);

    expect(array_map(fn ($answer) => count(Browser::json($answer)['applied']), $answers))->toBe([2, 2])
        ->and(DB::table('records')->sum('n'))->toEqual(12)
        ->and(DB::table('changes')->orderBy('rev')->pluck('rev')->all())->toBe([1, 2, 3, 4]);
});

test('somebody who is removed while their changes stand in line writes nothing', function () {
    $ali = User::factory()->create();
    $this->shed->people()->attach($ali, ['role' => Role::Editor]);

    [$answer] = atTheSameMoment(
        $this->lockShed,
        [($this->sync)(Browser::of($ali), [put(eggs(5))])],
        meanwhile: fn () => $this->shed->people()->detach($ali),
    );

    expect($answer->getStatusCode())->toBe(404)->and(DB::table('changes')->count())->toBe(0);
});

test('the same new shed twice', function () {
    $browser = Browser::of($this->sara);
    $id = (string) Str::uuid();
    $send = fn () => $browser->send('POST', '/api/sheds', ['id' => $id, 'name' => 'New shed']);

    $answers = atTheSameMoment(fn () => Shed::factory()->create(['id' => $id]), [$send, $send]);

    $statuses = array_map(fn ($answer) => $answer->getStatusCode(), $answers);
    expect($statuses)->toEqualCanonicalizing([201, 200])
        ->and(Browser::json($answers[0]))->toBe(Browser::json($answers[1]))
        ->and($this->sara->sheds()->count())->toBe(2);
});

test('the same new account twice', function () {
    $account = ['name' => 'Ali', 'email' => 'ali@example.com', 'password' => 'brown hens'];
    $send = function () use ($account) {
        $browser = new Browser;
        $browser->send('GET', '/api/sanctum/csrf-cookie')->wait();

        return fn () => $browser->send('POST', '/api/register', $account);
    };

    $answers = atTheSameMoment(fn () => User::factory()->create(['email' => 'ali@example.com']), [$send(), $send()]);

    expect(array_map(fn ($answer) => $answer->getStatusCode(), $answers))->toEqualCanonicalizing([201, 422])
        ->and(User::where('email', 'ali@example.com')->count())->toBe(1);
});

test('two people open the same invite', function () {
    $guests = User::factory()->count(2)->create();
    Invite::factory()->for($this->shed)->for($this->sara, 'inviter')->token('the-token')->create();

    $answers = atTheSameMoment(
        fn () => Invite::lockForUpdate()->get(),
        $guests->map(fn (User $guest) => Browser::of($guest))
            ->map(fn (Browser $browser) => fn () => $browser->send('POST', '/api/invites/the-token/accept'))->all(),
    );

    expect(array_map(fn ($answer) => $answer->getStatusCode(), $answers))->toEqualCanonicalizing([200, 404])
        ->and($this->shed->people()->count())->toBe(2);
});

test('one person opens two invites', function () {
    $guest = User::factory()->create();
    foreach (['first', 'second'] as $token) {
        Invite::factory()->for($this->shed)->for($this->sara, 'inviter')->token($token)->create();
    }
    $browser = Browser::of($guest);
    $accept = fn (string $token) => fn () => $browser->send('POST', "/api/invites/{$token}/accept");

    $answers = atTheSameMoment(
        fn () => $this->shed->people()->attach($guest, ['role' => Role::Editor]),
        [$accept('first'), $accept('second')],
    );

    expect(array_map(fn ($answer) => $answer->getStatusCode(), $answers))->toBe([200, 200])
        ->and($this->shed->people()->count())->toBe(2)
        ->and(Invite::whereNull('used_at')->count())->toBe(1);
});
