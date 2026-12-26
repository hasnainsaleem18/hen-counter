<?php

use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** The database refuses what the code should never write, so a mistake in the code cannot spoil the numbers. */
beforeEach(function () {
    $this->sara = User::factory()->create();
    $this->shed = shedOf($this->sara);
    $this->record = [
        'shed_id' => $this->shed->id, 'id' => (string) Str::uuid(), 'kind' => 'eggs', 'n' => 2, 'by_hand' => 0,
        'day' => '2026-12-26', 'at' => 1, 'deleted' => false, 'rev' => 1,
    ];
    $this->change = ['shed_id' => $this->shed->id, 'id' => (string) Str::uuid(), 'rev' => 1];
});

test('records', function (array $wrong, string $rule) {
    expect(fn () => DB::table('records')->insert([...$this->record, ...$wrong]))->toThrow(QueryException::class, $rule);
})->with([
    [['kind' => 'ducks'], 'records_n_fits_kind'],
    [['kind' => 'start'], 'records_n_fits_kind'],
    [['kind' => 'new'], 'records_n_fits_kind'],
    [['kind' => 'died'], 'records_n_fits_kind'],
    [['kind' => 'found'], 'records_n_fits_kind'],
    [['kind' => 'count', 'n' => -1], 'violates check constraint'],
    [['kind' => 'count', 'n' => 100_001], 'records_n_fits_kind'],
    [['n' => -100_001], 'records_n_fits_kind'],
    [['n' => 100_001], 'records_n_fits_kind'],
    [['by_hand' => 1], 'records_by_hand_fits_count'],
    [['kind' => 'count', 'by_hand' => 3], 'records_by_hand_fits_count'],
    [['at' => -1], 'records_at_is_not_negative'],
    [['rev' => 0], 'records_rev_is_positive'],
]);

test('one record for an id, and one for a rev', function (array $second, string $rule) {
    DB::table('records')->insert($this->record);

    expect(fn () => DB::table('records')->insert([...$this->record, ...$second]))->toThrow(QueryException::class, $rule);
})->with([
    [['rev' => 2], 'records_pkey'],
    [['id' => '0198f3a4-0000-7000-8000-000000000001'], 'records_shed_id_rev_unique'],
]);

test('one change for an id, and one for a rev', function (array $second, string $rule) {
    DB::table('changes')->insert($this->change);

    expect(fn () => DB::table('changes')->insert([...$this->change, ...$second]))->toThrow(QueryException::class, $rule);
})->with([
    [['rev' => 2], 'changes_pkey'],
    [['id' => '0198f3a4-0000-7000-8000-000000000001'], 'changes_shed_id_rev_unique'],
    [['id' => '0198f3a4-0000-7000-8000-000000000001', 'rev' => 0], 'changes_rev_is_positive'],
]);

test('accounts and sheds', function (Closure $wrong, string $rule) {
    expect(fn () => $wrong->call($this))->toThrow(QueryException::class, $rule);
})->with([
    [fn () => DB::table('sheds')->update(['user_id' => null]), 'user_id'],
    [fn () => DB::table('sheds')->update(['user_id' => (string) Str::uuid()]), 'sheds_user_id_foreign'],
    [fn () => DB::table('sheds')->update(['name' => ' ']), 'sheds_name_is_not_empty'],
    [fn () => DB::table('users')->update(['email' => 'Sara@example.com']), 'users_email_is_lower_case'],
    [fn () => User::factory()->create(['email' => $this->sara->email]), 'users_email_unique'],
]);

test('with an account go its sheds and all that is in them, and nothing of anybody else', function () {
    $other = shedOf(User::factory()->create());
    foreach ([$this->shed->id, $other->id] as $shedId) {
        DB::table('records')->insert(['shed_id' => $shedId] + $this->record);
        DB::table('changes')->insert(['shed_id' => $shedId] + $this->change);
    }

    $this->sara->delete();

    expect(DB::table('sheds')->pluck('id')->all())->toBe([$other->id])
        ->and(DB::table('records')->pluck('shed_id')->all())->toBe([$other->id])
        ->and(DB::table('changes')->pluck('shed_id')->all())->toBe([$other->id]);
});
