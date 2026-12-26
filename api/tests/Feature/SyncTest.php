<?php

use App\Enums\Role;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\postJson;

beforeEach(function () {
    $this->sara = User::factory()->create(['name' => 'Sara']);
    $this->shed = shedOf($this->sara);
    actingAs($this->sara);
});

test('a first change comes back as a record and a log line', function () {
    $change = put(eggs(2), ['at' => 1_798_291_077_000]);

    sync($this->shed, [$change])->assertOk()->assertExactJson([
        'applied' => [$change['id']],
        'refused' => [],
        'records' => [[
            'id' => $change['record'], 'kind' => 'eggs', 'n' => 2, 'by_hand' => 0, 'day' => '2026-12-26', 'at' => 1_798_291_076_000,
            'by' => $this->sara->id, 'by_name' => 'Sara', 'deleted' => false, 'rev' => 1,
        ]],
        'log' => [[
            'id' => $change['id'], 'record' => $change['record'], 'action' => 'add', 'before' => null, 'after' => eggs(2),
            'undoes' => null, 'by' => $this->sara->id, 'by_name' => 'Sara', 'at' => 1_798_291_077_000, 'rev' => 1,
        ]],
        'cursor' => 1,
        'more' => false,
    ]);
});

test('an empty shed has nothing to say', function () {
    sync($this->shed)->assertExactJson(['applied' => [], 'refused' => [], 'records' => [], 'log' => [], 'cursor' => 0, 'more' => false]);
});

test('sending the same batch twice has the effect of sending it once', function () {
    $batch = [put(eggs(2)), put(eggs(3)), put(eggs(-1))];
    $first = sync($this->shed, $batch);

    $second = sync($this->shed, $batch);

    expect($second->json())->toBe($first->json())
        ->and(DB::table('records')->sum('n'))->toEqual(4)
        ->and(DB::table('changes')->count())->toBe(3);
});

test('the same change twice in one batch counts once', function () {
    $change = put(eggs(2));

    sync($this->shed, [$change, $change])->assertJsonPath('applied', [$change['id']])->assertJsonPath('cursor', 1)->assertJsonCount(1, 'log');
});

test('a change id that was used before changes nothing, whatever it says now', function () {
    $change = put(eggs(2));
    sync($this->shed, [$change]);

    sync($this->shed, [['data' => eggs(99)] + $change, put(eggs(5), ['id' => $change['id']])])
        ->assertJsonPath('applied', [$change['id']])
        ->assertJsonPath('records.0.n', 2)
        ->assertJsonCount(1, 'records');
});

test('capitals in an id do not make it another id', function () {
    $change = put(eggs(2));
    sync($this->shed, [$change]);
    $shouted = ['id' => strtoupper($change['id']), 'record' => strtoupper($change['record'])] + $change;

    sync($this->shed, [$shouted])->assertJsonPath('applied', [$shouted['id']])->assertJsonPath('cursor', 1);
});

test('editing keeps the record and logs what it was', function () {
    $first = put(eggs(2));
    $edit = put(eggs(7, ['day' => '2026-12-25']), ['record' => $first['record']]);
    sync($this->shed, [$first]);

    $answer = sync($this->shed, [$edit], cursor: 1)->assertJsonCount(1, 'records')->assertJsonCount(1, 'log');

    expect($answer->json('records.0'))->toMatchArray(['id' => $first['record'], 'n' => 7, 'day' => '2026-12-25', 'rev' => 2])
        ->and($answer->json('log.0'))->toMatchArray(['action' => 'edit', 'rev' => 2])
        ->and($answer->json('log.0.before'))->toEqual(eggs(2))
        ->and($answer->json('log.0.after'))->toEqual(eggs(7, ['day' => '2026-12-25']));
});

test('one record changed three times in one batch', function () {
    $first = put(eggs(1));
    $second = put(eggs(2), ['record' => $first['record']]);
    $third = del($first['record']);

    $answer = sync($this->shed, [$first, $second, $third])->assertJsonPath('cursor', 3)->assertJsonCount(1, 'records');

    expect($answer->json('records.0'))->toMatchArray(['n' => 2, 'deleted' => true, 'rev' => 3])
        ->and($answer->json('log.*.action'))->toBe(['add', 'edit', 'delete'])
        ->and($answer->json('log.*.rev'))->toBe([1, 2, 3])
        ->and($answer->json('log.*.before.n'))->toBe([null, 1, 2])
        ->and($answer->json('log.*.after.n'))->toBe([1, 2, null]);
});

test('deleting, and undoing the delete', function () {
    $add = put(eggs(2));
    $delete = del($add['record']);
    $undo = put(eggs(2), ['record' => $add['record'], 'undoes' => $delete['id']]);

    $deleted = sync($this->shed, [$add, $delete])->json();
    expect($deleted['records'][0])->toMatchArray(['deleted' => true, 'n' => 2, 'kind' => 'eggs'])
        ->and($deleted['log'][1])->toMatchArray(['action' => 'delete', 'after' => null])
        ->and($deleted['log'][1]['before'])->toEqual(eggs(2));

    $back = sync($this->shed, [$undo], cursor: 2)->json();
    expect($back['records'][0])->toMatchArray(['deleted' => false, 'n' => 2, 'rev' => 3])
        ->and($back['log'][0])->toMatchArray(['action' => 'add', 'before' => null, 'undoes' => $delete['id']])
        ->and($back['log'][0]['after'])->toEqual(eggs(2));
});

test('two phones that delete the same record are both in the log', function () {
    $add = put(eggs(2));

    $answer = sync($this->shed, [$add, del($add['record']), del($add['record'])]);

    expect($answer->json('log.*.action'))->toBe(['add', 'delete', 'delete'])
        ->and($answer->json('log.2.before'))->toEqual(eggs(2))
        ->and($answer->json('records.0.deleted'))->toBeTrue();
});

test('the kind of a record never changes, also not after a delete', function () {
    $eggs = put(eggs(2));
    $wrong = fn () => put(eggs(2, ['kind' => 'new']), ['record' => $eggs['record']]);

    sync($this->shed, [$eggs, $before = $wrong(), del($eggs['record']), $after = $wrong()])
        ->assertJsonPath('refused', [
            ['id' => $before['id'], 'reason' => 'invalid'],
            ['id' => $after['id'], 'reason' => 'invalid'],
        ])
        ->assertJsonPath('records.0.kind', 'eggs');
});

test('one bad change does not stop the others', function () {
    $unknown = del((string) Str::uuid());
    $bad = put(eggs(100_001));
    [$one, $two] = [put(eggs(1)), put(eggs(2))];

    sync($this->shed, [$one, $unknown, $bad, $two])
        ->assertOk()
        ->assertJsonPath('applied', [$one['id'], $two['id']])
        ->assertJsonPath('refused', [
            ['id' => $unknown['id'], 'reason' => 'unknown_record'],
            ['id' => $bad['id'], 'reason' => 'invalid'],
        ])
        ->assertJsonPath('cursor', 2);
});

test('a refused change can be sent again when it is right', function () {
    $change = put(eggs(100_001));
    sync($this->shed, [$change])->assertJsonCount(0, 'applied');

    sync($this->shed, [['data' => eggs(10)] + $change])->assertJsonPath('applied', [$change['id']]);
});

test('numbers inside the limits', function (string $kind, int $n, int $byHand = 0) {
    sync($this->shed, [put(eggs($n, ['kind' => $kind, 'by_hand' => $byHand]))])->assertJsonCount(1, 'applied')->assertJsonPath('records.0.n', $n);
})->with([
    ['start', 0], ['start', 100_000], ['new', 1], ['new', 100_000], ['died', 1], ['died', 100_000],
    ['count', 0], ['count', 100_000], ['count', 58, 58], ['found', 1], ['found', 100_000], ['eggs', -100_000], ['eggs', 0], ['eggs', 100_000],
]);

test('content that breaks a rule is refused', function (array $data) {
    sync($this->shed, [$change = put([...eggs(2), ...$data])])
        ->assertOk()
        ->assertJsonPath('applied', [])
        ->assertJsonPath('refused', [['id' => $change['id'], 'reason' => 'invalid']])
        ->assertJsonPath('cursor', 0);
})->with([
    'start below 0' => [['kind' => 'start', 'n' => -1]],
    'start too large' => [['kind' => 'start', 'n' => 100_001]],
    'no new hens' => [['kind' => 'new', 'n' => 0]],
    'no dead hens' => [['kind' => 'died', 'n' => 0]],
    'no found hens' => [['kind' => 'found', 'n' => 0]],
    'count below 0' => [['kind' => 'count', 'n' => -1]],
    'eggs too few' => [['n' => -100_001]],
    'a huge number' => [['n' => PHP_INT_MAX]],
    'half an egg' => [['n' => 1.5]],
    'a number as text' => [['n' => '2']],
    'no number' => [['n' => null]],
    'unknown kind' => [['kind' => 'ducks']],
    'kind that is not text' => [['kind' => ['eggs']]],
    'more by hand than counted' => [['kind' => 'count', 'n' => 5, 'by_hand' => 6]],
    'by hand below 0' => [['kind' => 'count', 'n' => 5, 'by_hand' => -1]],
    'eggs by hand' => [['n' => 5, 'by_hand' => 1]],
    'a day that does not exist' => [['day' => '2026-02-30']],
    'a day in another form' => [['day' => '26.12.2026']],
    'a day without zeros' => [['day' => '2026-1-2']],
    'a day with a time' => [['day' => '2026-12-26T00:00:00']],
    'year 0' => [['day' => '0000-01-01']],
    'no day' => [['day' => null]],
    'time before 1970' => [['at' => -1]],
    'time as text' => [['at' => '1798291076000']],
]);

test('a change that is not a change is refused', function (array $over) {
    sync($this->shed, [['id' => $id = (string) Str::uuid()] + $over + put()])
        ->assertOk()->assertJsonPath('refused', [['id' => $id, 'reason' => 'invalid']]);
})->with([
    'unknown action' => [['action' => 'burn']],
    'no action' => [['action' => null]],
    'record without an id' => [['record' => null]],
    'record with a wrong id' => [['record' => '7']],
    'put without content' => [['data' => null]],
    'content that is not a list of fields' => [['data' => 'eggs']],
    'delete with content' => [['action' => 'delete']],
    'undoes something that is not an id' => [['undoes' => 'yesterday']],
    'no time' => [['at' => null]],
    'time below 0' => [['at' => -1]],
]);

test('a change whose own id is not a UUID is refused by that name', function () {
    sync($this->shed, [put(null, ['id' => 'first'])])->assertOk()->assertJsonPath('refused', [['id' => 'first', 'reason' => 'invalid']]);
});

test('a clock may run ahead by a day, not more', function (string $where) {
    $this->freezeTime();
    $at = fn (int $ms) => $where === 'record' ? put(eggs(1, ['at' => $ms])) : put(eggs(1), ['at' => $ms]);
    [$fine, $far] = [$at(nowMs() + DAY_IN_MS), $at(nowMs() + DAY_IN_MS + 1)];

    sync($this->shed, [$fine, $far])
        ->assertJsonPath('applied', [$fine['id']])
        ->assertJsonPath('refused', [['id' => $far['id'], 'reason' => 'invalid']]);
})->with(['record', 'change']);

test('a request that is not a sync is 422', function (array $body, string $field) {
    postJson("/api/sheds/{$this->shed->id}/sync", $body)->assertStatus(422)->assertJsonValidationErrorFor($field);
    expect(DB::table('changes')->count())->toBe(0);
})->with([
    'nothing' => [[], 'cursor'],
    'no changes' => [['cursor' => 0], 'changes'],
    'cursor below 0' => [['cursor' => -1, 'changes' => []], 'cursor'],
    'cursor as text' => [['cursor' => 'x', 'changes' => []], 'cursor'],
    'changes with names' => [['cursor' => 0, 'changes' => ['a' => ['id' => 'x']]], 'changes'],
    'a change that is a number' => [['cursor' => 0, 'changes' => [7]], 'changes.0'],
    'a change without an id' => [['cursor' => 0, 'changes' => [['action' => 'put']]], 'changes.0.id'],
]);

test('200 changes fit, 201 do not, and then none is applied', function () {
    $changes = array_map(fn () => put(eggs(1)), range(1, 201));

    sync($this->shed, $changes)->assertStatus(422)->assertJsonValidationErrorFor('changes');
    expect(DB::table('changes')->count())->toBe(0);

    sync($this->shed, array_slice($changes, 0, 200))->assertOk()->assertJsonCount(200, 'applied')->assertJsonPath('cursor', 200);
});

test('a full batch asks the database as many questions as a single change', function () {
    sync($this->shed);
    $count = function (int $changes): int {
        $batch = array_map(fn () => put(eggs(1)), range(1, $changes));
        DB::enableQueryLog();
        DB::flushQueryLog();
        sync($this->shed, $batch)->assertJsonCount($changes, 'applied');

        return count(DB::getQueryLog());
    };

    expect($count(200))->toBe($count(1));
});

test('the answer holds 500 revs and says when there is more', function () {
    foreach (range(1, 3) as $_) {
        sync($this->shed, array_map(fn () => put(eggs(1)), range(1, 200)));
    }

    $first = sync($this->shed)->assertJsonPath('cursor', 500)->assertJsonPath('more', true)->assertJsonCount(500, 'records')->assertJsonCount(500, 'log');
    $second = sync($this->shed, cursor: 500)->assertJsonPath('cursor', 600)->assertJsonPath('more', false)->assertJsonCount(100, 'records')->assertJsonCount(100, 'log');

    $ids = [...$first->json('records.*.id'), ...$second->json('records.*.id')];
    expect(array_unique($ids))->toHaveCount(600)
        ->and($second->json('log.0.rev'))->toBe(501);
    sync($this->shed, cursor: 600)->assertJsonPath('more', false)->assertJsonCount(0, 'log');
});

test('exactly 500 is not more', function () {
    foreach ([200, 200, 100] as $many) {
        sync($this->shed, array_map(fn () => put(eggs(1)), range(1, $many)));
    }

    sync($this->shed)->assertJsonPath('cursor', 500)->assertJsonPath('more', false);
});

test('a record that changed later comes with the later page', function () {
    $early = put(eggs(1));
    sync($this->shed, [$early]);
    foreach ([200, 200, 99] as $many) {
        sync($this->shed, array_map(fn () => put(eggs(1)), range(1, $many)));
    }
    sync($this->shed, [put(eggs(9), ['record' => $early['record']])]);

    expect(sync($this->shed)->json('records.*.id'))->not->toContain($early['record'])
        ->and(sync($this->shed, cursor: 500)->json('records'))->toHaveCount(1)
        ->and(sync($this->shed, cursor: 500)->json('records.0'))->toMatchArray(['id' => $early['record'], 'n' => 9, 'rev' => 501]);
});

test('a phone that is ahead of the server gets everything again', function () {
    sync($this->shed, [put(eggs(1)), put(eggs(2))]);

    sync($this->shed, cursor: 900)->assertJsonPath('cursor', 2)->assertJsonCount(2, 'records')->assertJsonCount(2, 'log');
});

test('a phone that is ahead gets everything again, also when its own changes catch up with it', function () {
    sync($this->shed, [put(eggs(1)), put(eggs(2))]);

    sync($this->shed, [put(eggs(3)), put(eggs(4))], cursor: 3)->assertJsonPath('cursor', 4)->assertJsonCount(4, 'records')->assertJsonCount(4, 'log');
});

test('an editor writes, under their own name', function () {
    $ali = User::factory()->create(['name' => 'Ali']);
    $this->shed->people()->attach($ali, ['role' => Role::Editor]);
    $add = put(eggs(2));
    sync($this->shed, [$add]);

    actingAs($ali);
    $answer = sync($this->shed, [put(eggs(3), ['record' => $add['record']])]);

    expect($answer->json('records.0'))->toMatchArray(['by' => $ali->id, 'by_name' => 'Ali'])
        ->and($answer->json('log.*.by_name'))->toBe(['Sara', 'Ali']);
});

test('a viewer sees everything and changes nothing', function () {
    $add = put(eggs(2));
    sync($this->shed, [$add]);
    $viewer = User::factory()->create();
    $this->shed->people()->attach($viewer, ['role' => Role::Viewer]);

    actingAs($viewer);
    $tries = [put(eggs(3)), del($add['record']), put(eggs(100_001))];
    sync($this->shed, $tries)
        ->assertOk()
        ->assertJsonPath('applied', [])
        ->assertJsonPath('refused', array_map(fn (array $change) => ['id' => $change['id'], 'reason' => 'not_allowed'], $tries))
        ->assertJsonPath('cursor', 1)
        ->assertJsonCount(1, 'records');
});

test('an editor who became a viewer still hears that an earlier change arrived', function () {
    $ali = User::factory()->create();
    $this->shed->people()->attach($ali, ['role' => Role::Editor]);
    $change = put(eggs(2));
    actingAs($ali);
    sync($this->shed, [$change]);
    $this->shed->people()->updateExistingPivot($ali->id, ['role' => Role::Viewer]);

    sync($this->shed, [$change])->assertJsonPath('applied', [$change['id']])->assertJsonPath('refused', []);
});

test('the same ids in two sheds stay two things', function () {
    $other = shedOf(User::factory()->create());
    $change = put(eggs(2));
    sync($this->shed, [$change])->assertJsonCount(1, 'applied');

    actingAs($other->people()->sole());
    sync($other, [['data' => eggs(40)] + $change])->assertJsonPath('applied', [$change['id']])->assertJsonPath('records.0.n', 40);

    actingAs($this->sara);
    sync($this->shed)->assertJsonPath('records.0.n', 2)->assertJsonCount(1, 'log');
});

test('a delete does not say whether another shed has the record', function () {
    $other = shedOf(User::factory()->create());
    $theirs = put(eggs(2));
    actingAs($other->people()->sole());
    sync($other, [$theirs]);

    actingAs($this->sara);
    sync($this->shed, [$delete = del($theirs['record'])])->assertJsonPath('refused', [['id' => $delete['id'], 'reason' => 'unknown_record']]);
});

test('a record of a person whose account is gone stays, without a name', function () {
    $ali = User::factory()->create();
    $this->shed->people()->attach($ali, ['role' => Role::Editor]);
    actingAs($ali);
    sync($this->shed, [put(eggs(2))]);
    $ali->delete();

    actingAs($this->sara);
    $answer = sync($this->shed);
    expect($answer->json('records.0'))->toMatchArray(['by' => null, 'by_name' => null])
        ->and($answer->json('log.0'))->toMatchArray(['by' => null, 'by_name' => null]);
});
