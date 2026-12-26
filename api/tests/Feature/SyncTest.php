<?php

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\postJson;

beforeEach(function () {
    $this->sara = User::factory()->create();
    $this->shed = shedOf($this->sara);
    actingAs($this->sara);
});

test('a first change comes back as a record', function () {
    $change = put(eggs(2));

    sync($this->shed, [$change])->assertOk()->assertExactJson([
        'applied' => [$change['id']],
        'refused' => [],
        'records' => [[
            'id' => $change['record'], 'kind' => 'eggs', 'n' => 2, 'by_hand' => 0, 'day' => '2026-12-26', 'at' => 1_798_291_076_000,
            'deleted' => false, 'rev' => 1,
        ]],
        'cursor' => 1,
        'more' => false,
        'restores' => [],
    ]);
});

test('an empty shed has nothing to say', function () {
    sync($this->shed)->assertExactJson(['applied' => [], 'refused' => [], 'records' => [], 'cursor' => 0, 'more' => false, 'restores' => []]);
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

    sync($this->shed, [$change, $change])->assertJsonPath('applied', [$change['id']])->assertJsonPath('cursor', 1);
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

test('editing keeps the record and gives it a new rev', function () {
    $first = put(eggs(2));
    $edit = put(eggs(7, ['day' => '2026-12-25']), ['record' => $first['record']]);
    sync($this->shed, [$first]);

    $answer = sync($this->shed, [$edit], cursor: 1)->assertJsonCount(1, 'records');

    expect($answer->json('records.0'))->toMatchArray(['id' => $first['record'], 'n' => 7, 'day' => '2026-12-25', 'rev' => 2]);
});

test('one record changed three times in one batch', function () {
    $first = put(eggs(1));
    $second = put(eggs(2), ['record' => $first['record']]);
    $third = del($first['record']);

    $answer = sync($this->shed, [$first, $second, $third])->assertJsonPath('cursor', 3)->assertJsonCount(1, 'records');

    expect($answer->json('records.0'))->toMatchArray(['n' => 2, 'deleted' => true, 'rev' => 3])
        ->and(DB::table('changes')->orderBy('rev')->pluck('id')->all())->toBe([$first['id'], $second['id'], $third['id']]);
});

test('deleting, and bringing back', function () {
    $add = put(eggs(2));

    $deleted = sync($this->shed, [$add, del($add['record'])]);
    expect($deleted->json('records.0'))->toMatchArray([...eggs(2), 'deleted' => true, 'rev' => 2]);

    $back = sync($this->shed, [put(eggs(3), ['record' => $add['record']])], cursor: 2);
    expect($back->json('records.0'))->toMatchArray([...eggs(3), 'deleted' => false, 'rev' => 3]);
});

test('two phones that delete the same record are both told that it worked', function () {
    $add = put(eggs(2));

    sync($this->shed, [$add, $one = del($add['record']), $two = del($add['record'])])
        ->assertJsonPath('applied', [$add['id'], $one['id'], $two['id']])
        ->assertJsonPath('records.0.deleted', true)
        ->assertJsonPath('records.0.rev', 3);
});

test('the kind of a record never changes, also not after a delete', function () {
    $eggs = put(eggs(2));
    $wrong = fn () => put(eggs(2, ['kind' => 'count']), ['record' => $eggs['record']]);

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
    ['count', 0], ['count', 100_000], ['count', 58, 58], ['eggs', -100_000], ['eggs', 0], ['eggs', 100_000],
]);

test('content that breaks a rule is refused', function (array $data) {
    sync($this->shed, [$change = put([...eggs(2), ...$data])])
        ->assertOk()
        ->assertJsonPath('applied', [])
        ->assertJsonPath('refused', [['id' => $change['id'], 'reason' => 'invalid']])
        ->assertJsonPath('cursor', 0);
})->with([
    'hens at the beginning, from an old app' => [['kind' => 'start']],
    'new hens, from an old app' => [['kind' => 'new']],
    'dead hens, from an old app' => [['kind' => 'died']],
    'found hens, from an old app' => [['kind' => 'found']],
    'count below 0' => [['kind' => 'count', 'n' => -1]],
    'count too large' => [['kind' => 'count', 'n' => 100_001]],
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

    $first = sync($this->shed)->assertJsonPath('cursor', 500)->assertJsonPath('more', true)->assertJsonCount(500, 'records');
    $second = sync($this->shed, cursor: 500)->assertJsonPath('cursor', 600)->assertJsonPath('more', false)->assertJsonCount(100, 'records');

    $ids = [...$first->json('records.*.id'), ...$second->json('records.*.id')];
    expect(array_unique($ids))->toHaveCount(600)
        ->and($second->json('records.0.rev'))->toBe(501);
    sync($this->shed, cursor: 600)->assertJsonPath('more', false)->assertJsonCount(0, 'records');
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

    sync($this->shed, cursor: 900)->assertJsonPath('cursor', 2)->assertJsonCount(2, 'records');
});

test('a phone that is ahead gets everything again, also when its own changes catch up with it', function () {
    sync($this->shed, [put(eggs(1)), put(eggs(2))]);

    sync($this->shed, [put(eggs(3)), put(eggs(4))], cursor: 3)->assertJsonPath('cursor', 4)->assertJsonCount(4, 'records');
});

test('the same ids in two sheds stay two things', function () {
    $other = shedOf($ali = User::factory()->create());
    $change = put(eggs(2));
    sync($this->shed, [$change])->assertJsonCount(1, 'applied');

    actingAs($ali);
    sync($other, [['data' => eggs(40)] + $change])->assertJsonPath('applied', [$change['id']])->assertJsonPath('records.0.n', 40);

    actingAs($this->sara);
    sync($this->shed)->assertJsonPath('records.0.n', 2)->assertJsonCount(1, 'records');
});

test('a delete does not say whether another shed has the record', function () {
    $other = shedOf($ali = User::factory()->create());
    $theirs = put(eggs(2));
    actingAs($ali);
    sync($other, [$theirs]);

    actingAs($this->sara);
    sync($this->shed, [$delete = del($theirs['record'])])->assertJsonPath('refused', [['id' => $delete['id'], 'reason' => 'unknown_record']]);
});
