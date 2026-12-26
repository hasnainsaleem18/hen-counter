<?php

use App\Enums\Role;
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
        'day' => '2026-12-26', 'at' => 1, 'deleted' => false, 'user_id' => $this->sara->id, 'rev' => 1,
    ];
    $this->change = [
        'shed_id' => $this->shed->id, 'id' => (string) Str::uuid(), 'record_id' => $this->record['id'], 'action' => 'add',
        'before' => null, 'after' => '{"n":2}', 'undoes' => null, 'user_id' => $this->sara->id, 'at' => 1, 'rev' => 1,
    ];
});

test('records', function (array $wrong, string $rule) {
    expect(fn () => DB::table('records')->insert([...$this->record, ...$wrong]))->toThrow(QueryException::class, $rule);
})->with([
    [['kind' => 'ducks'], 'records_n_fits_kind'],
    [['kind' => 'new', 'n' => 0], 'records_n_fits_kind'],
    [['kind' => 'start', 'n' => -1], 'records_n_fits_kind'],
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

test('changes', function (array $wrong, string $rule) {
    DB::table('records')->insert($this->record);

    expect(fn () => DB::table('changes')->insert([...$this->change, ...$wrong]))->toThrow(QueryException::class, $rule);
})->with([
    [['action' => 'burn'], 'changes_action_fits_before_and_after'],
    [['before' => '{}'], 'changes_action_fits_before_and_after'],
    [['action' => 'edit'], 'changes_action_fits_before_and_after'],
    [['action' => 'delete'], 'changes_action_fits_before_and_after'],
    [['record_id' => '0198f3a4-0000-7000-8000-000000000001'], 'changes_shed_id_record_id_foreign'],
    [['rev' => 0], 'changes_rev_is_positive'],
]);

test('people and sheds', function (Closure $wrong, string $rule) {
    expect(fn () => $wrong->call($this))->toThrow(QueryException::class, $rule);
})->with([
    [fn () => $this->shed->people()->attach(User::factory()->create(), ['role' => Role::Owner]), 'shed_user_has_one_owner'],
    [fn () => DB::table('shed_user')->update(['role' => 'boss']), 'shed_user_role_is_known'],
    [fn () => DB::table('sheds')->update(['name' => ' ']), 'sheds_name_is_not_empty'],
    [fn () => DB::table('users')->update(['email' => 'Sara@example.com']), 'users_email_is_lower_case'],
    [fn () => User::factory()->create(['email' => $this->sara->email]), 'users_email_unique'],
    [fn () => DB::table('invites')->insert([
        'id' => Str::uuid(), 'shed_id' => $this->shed->id, 'invited_by' => $this->sara->id, 'role' => 'owner',
        'token_hash' => str_repeat('0', 64), 'expires_at' => now(),
    ]), 'invites_role_is_known'],
]);
