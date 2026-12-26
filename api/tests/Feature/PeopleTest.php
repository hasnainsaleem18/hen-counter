<?php

use App\Enums\Role;
use App\Models\Shed;
use App\Models\User;
use Illuminate\Support\Str;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\deleteJson;
use function Pest\Laravel\getJson;
use function Pest\Laravel\patchJson;

beforeEach(function () {
    [$this->owner, $this->editor, $this->viewer] = User::factory()->count(3)->create();
    $this->shed = Shed::factory()
        ->ownedBy($this->owner)->with($this->editor, Role::Editor)->with($this->viewer, Role::Viewer)->create();
    $this->people = "/api/sheds/{$this->shed->id}/people";
});

test('everybody in the shed sees who else is in it, and no email addresses', function (string $who) {
    $line = fn (User $user, string $role) => ['id' => $user->id, 'name' => $user->name, 'role' => $role];

    actingAs($this->{$who})->getJson($this->people)->assertOk()->assertExactJson(['people' => [
        $line($this->owner, 'owner'), $line($this->editor, 'editor'), $line($this->viewer, 'viewer'),
    ]]);
})->with(['owner', 'editor', 'viewer']);

test('the owner decides who can change things', function () {
    actingAs($this->owner);

    patchJson("{$this->people}/{$this->viewer->id}", ['role' => 'editor'])
        ->assertOk()
        ->assertExactJson(['person' => ['id' => $this->viewer->id, 'name' => $this->viewer->name, 'role' => 'editor']]);
    expect($this->shed->roleOf($this->viewer))->toBe(Role::Editor);

    patchJson("{$this->people}/{$this->viewer->id}", ['role' => 'viewer'])->assertOk();
    expect($this->shed->roleOf($this->viewer))->toBe(Role::Viewer);
});

test('only the owner changes roles', function (string $who) {
    actingAs($this->{$who})->patchJson("{$this->people}/{$this->viewer->id}", ['role' => 'editor'])
        ->assertForbidden()->assertExactJson(['message' => 'Only the owner can do this.']);
    expect($this->shed->roleOf($this->viewer))->toBe(Role::Viewer);
})->with(['editor', 'viewer']);

test('the owner stays the owner', function () {
    actingAs($this->owner);

    patchJson("{$this->people}/{$this->owner->id}", ['role' => 'viewer'])->assertForbidden()
        ->assertExactJson(['message' => 'The owner of a shed cannot change.']);
    deleteJson("{$this->people}/{$this->owner->id}")->assertForbidden()
        ->assertExactJson(['message' => 'The owner cannot leave the shed.']);
    actingAs($this->editor)->deleteJson("{$this->people}/{$this->owner->id}")->assertForbidden();

    expect($this->shed->roleOf($this->owner))->toBe(Role::Owner);
});

test('nobody can be made owner, or anything unknown', function (mixed $role) {
    actingAs($this->owner)->patchJson("{$this->people}/{$this->viewer->id}", ['role' => $role])
        ->assertStatus(422)->assertJsonValidationErrorFor('role');
    expect($this->shed->roleOf($this->viewer))->toBe(Role::Viewer);
})->with(['owner', 'boss', '', null, [['editor']]]);

test('the owner removes a person, who then finds no shed', function () {
    actingAs($this->owner)->deleteJson("{$this->people}/{$this->editor->id}")->assertNoContent();

    actingAs($this->editor);
    sync($this->shed)->assertNotFound();
    getJson('/api/me')->assertOk()->assertJsonPath('sheds', []);
});

test('a person can leave', function (string $who) {
    actingAs($this->{$who})->deleteJson("{$this->people}/{$this->{$who}->id}")->assertNoContent();

    expect($this->shed->roleOf($this->{$who}))->toBeNull();
})->with(['editor', 'viewer']);

test('a person who is not the owner removes nobody else', function (string $who, string $whom) {
    actingAs($this->{$who})->deleteJson("{$this->people}/{$this->{$whom}->id}")->assertForbidden();

    expect($this->shed->people()->count())->toBe(3);
})->with([['editor', 'viewer'], ['viewer', 'editor']]);

test('a person of another shed is not found', function () {
    $other = User::factory()->create();
    shedOf($other);
    actingAs($this->owner);

    foreach ([$other->id, (string) Str::uuid(), 'x'] as $id) {
        patchJson("{$this->people}/{$id}", ['role' => 'editor'])->assertNotFound()->assertExactJson(['message' => 'Not found.']);
        deleteJson("{$this->people}/{$id}")->assertNotFound()->assertExactJson(['message' => 'Not found.']);
    }
});

test('what a removed person wrote stays, with their name', function () {
    actingAs($this->editor);
    sync($this->shed, [put()])->assertOk();

    actingAs($this->owner)->deleteJson("{$this->people}/{$this->editor->id}")->assertNoContent();

    sync($this->shed)->assertJsonPath('records.0.by_name', $this->editor->name)->assertJsonPath('log.0.by_name', $this->editor->name);
});
