<?php

use App\Enums\Role;
use App\Models\Shed;
use App\Models\User;
use Illuminate\Support\Str;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\patchJson;
use function Pest\Laravel\postJson;

beforeEach(function () {
    $this->sara = User::factory()->create();
    actingAs($this->sara);
});

test('a new shed keeps the id the phone gave it', function () {
    $id = (string) Str::uuid();

    postJson('/api/sheds', ['id' => $id, 'name' => ' Back shed '])
        ->assertCreated()
        ->assertExactJson(['shed' => ['id' => $id, 'name' => 'Back shed', 'role' => 'owner', 'people' => 1]]);
});

test('sending the same shed twice makes one shed', function () {
    $id = (string) Str::uuid();
    postJson('/api/sheds', ['id' => $id, 'name' => 'Back shed'])->assertCreated();

    postJson('/api/sheds', ['id' => $id, 'name' => 'Another name'])
        ->assertOk()
        ->assertExactJson(['shed' => ['id' => $id, 'name' => 'Back shed', 'role' => 'owner', 'people' => 1]]);

    expect(Shed::count())->toBe(1);
});

test('the id of a shed of somebody else does not exist', function () {
    $other = shedOf(User::factory()->create());

    postJson('/api/sheds', ['id' => $other->id, 'name' => 'Mine now'])->assertNotFound()->assertExactJson(['message' => 'Not found.']);

    expect($other->refresh()->name)->not->toBe('Mine now')->and($this->sara->sheds()->count())->toBe(0);
});

test('a member who sends the id again gets the shed as it is', function () {
    $shed = Shed::factory()->ownedBy(User::factory()->create())->with($this->sara, Role::Viewer)->create();

    postJson('/api/sheds', ['id' => $shed->id, 'name' => 'Mine now'])
        ->assertOk()->assertJsonPath('shed.role', 'viewer')->assertJsonPath('shed.name', $shed->name);
});

test('what a shed needs', function (array $body, string $field) {
    postJson('/api/sheds', $body)->assertStatus(422)->assertJsonValidationErrorFor($field);
    expect(Shed::count())->toBe(0);
})->with([
    'no id' => [['name' => 'Back shed'], 'id'],
    'an id that is not a UUID' => [['id' => '7', 'name' => 'Back shed'], 'id'],
    'no name' => [['id' => '0198f3a4-0000-7000-8000-000000000001'], 'name'],
    'an empty name' => [['id' => '0198f3a4-0000-7000-8000-000000000001', 'name' => '  '], 'name'],
    'a very long name' => [['id' => '0198f3a4-0000-7000-8000-000000000001', 'name' => str_repeat('a', 101)], 'name'],
]);

test('renaming', function (Role $role, int $status) {
    $shed = $role === Role::Owner
        ? shedOf($this->sara)
        : Shed::factory()->ownedBy(User::factory()->create())->with($this->sara, $role)->create();
    $old = $shed->name;

    $answer = patchJson("/api/sheds/{$shed->id}", ['name' => 'New name'])->assertStatus($status);

    if ($status === 200) {
        $answer->assertExactJson(['shed' => [
            'id' => $shed->id, 'name' => 'New name', 'role' => $role->value, 'people' => $role === Role::Owner ? 1 : 2,
        ]]);
    }
    expect($shed->refresh()->name)->toBe($status === 200 ? 'New name' : $old);
})->with([[Role::Owner, 200], [Role::Editor, 200], [Role::Viewer, 403]]);

test('a name cannot become empty', function () {
    $shed = shedOf($this->sara);

    patchJson("/api/sheds/{$shed->id}", ['name' => ''])->assertStatus(422)->assertJsonPath('errors.name', ['Give the shed a name.']);
});

test('for a stranger a shed looks exactly like no shed', function (string $method, string $rest, array $body) {
    $shed = shedOf($owner = User::factory()->create());
    $rest = str_replace('{owner}', $owner->id, $rest);

    $theirs = $this->json($method, "/api/sheds/{$shed->id}{$rest}", $body)->assertNotFound();
    $none = $this->json($method, '/api/sheds/'.Str::uuid().$rest, $body)->assertNotFound();
    $notAnId = $this->json($method, "/api/sheds/7{$rest}", $body)->assertNotFound();

    expect($theirs->json())->toBe(['message' => 'Not found.'])
        ->and($none->json())->toBe($theirs->json())
        ->and($notAnId->json())->toBe($theirs->json());
})->with([
    ['PATCH', '', ['name' => 'Mine']],
    ['PATCH', '', []],
    ['POST', '/sync', ['cursor' => 0, 'changes' => []]],
    ['POST', '/sync', []],
    ['GET', '/people', []],
    ['PATCH', '/people/{owner}', ['role' => 'viewer']],
    ['DELETE', '/people/{owner}', []],
    ['POST', '/invites', ['role' => 'editor']],
    ['POST', '/invites', []],
]);
