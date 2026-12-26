<?php

use App\Enums\Role;
use App\Models\Invite;
use App\Models\Shed;
use App\Models\User;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\freezeSecond;
use function Pest\Laravel\getJson;
use function Pest\Laravel\postJson;
use function Pest\Laravel\travel;

beforeEach(function () {
    $this->owner = User::factory()->create(['name' => 'Sara']);
    $this->guest = User::factory()->create();
    $this->shed = Shed::factory()->ownedBy($this->owner)->create(['name' => 'Back shed']);
    $this->invite = fn (string $token = 'the-token') => Invite::factory()
        ->for($this->shed)->for($this->owner, 'inviter')->token($token)->create();
});

test('the owner gets a link that is kept only as a hash', function () {
    freezeSecond();

    $answer = actingAs($this->owner)->postJson("/api/sheds/{$this->shed->id}/invites", ['role' => 'viewer'])->assertCreated();
    $token = $answer->json('token');

    $answer->assertExactJson(['token' => $token, 'expires_at' => now()->addDays(7)->getTimestampMs()]);
    expect($token)->toMatch('/^[A-Za-z0-9]{40,}$/')
        ->and(Invite::sole()->getAttributes())->not->toContain($token)
        ->and(Invite::sole()->role)->toBe(Role::Viewer);
    getJson("/api/invites/{$token}")->assertOk();
});

test('only the owner invites', function (Role $role) {
    $this->shed->people()->attach($this->guest, ['role' => $role]);

    actingAs($this->guest)->postJson("/api/sheds/{$this->shed->id}/invites", ['role' => 'viewer'])->assertForbidden();
    expect(Invite::count())->toBe(0);
})->with([Role::Editor, Role::Viewer]);

test('nobody is invited as owner', function (mixed $role) {
    actingAs($this->owner)->postJson("/api/sheds/{$this->shed->id}/invites", ['role' => $role])
        ->assertStatus(422)->assertJsonValidationErrorFor('role');
})->with(['owner', 'boss', null]);

test('the link says who invites to what, before signing in', function () {
    ($this->invite)();

    getJson('/api/invites/the-token')->assertOk()->assertExactJson(['shed' => 'Back shed', 'from' => 'Sara', 'role' => 'editor']);
});

test('joining', function () {
    ($this->invite)();

    actingAs($this->guest)->postJson('/api/invites/the-token/accept')->assertOk()->assertExactJson([
        'shed' => ['id' => $this->shed->id, 'name' => 'Back shed', 'role' => 'editor', 'people' => 2],
    ]);
    sync($this->shed, [put()])->assertJsonCount(1, 'applied');
});

test('a used, old or unknown link is not found', function (string $why) {
    $invite = ($this->invite)();
    match ($why) {
        'used' => $invite->update(['used_at' => now()]),
        'old' => travel(7)->days(),
        'unknown' => $invite->delete(),
    };

    getJson('/api/invites/the-token')->assertNotFound()->assertExactJson(['message' => 'Not found.']);
    actingAs($this->guest)->postJson('/api/invites/the-token/accept')->assertNotFound()->assertExactJson(['message' => 'Not found.']);
    expect($this->shed->people()->count())->toBe(1);
})->with(['used', 'old', 'unknown']);

test('a link lets in one person', function () {
    ($this->invite)();
    actingAs($this->guest)->postJson('/api/invites/the-token/accept')->assertOk();

    actingAs(User::factory()->create())->postJson('/api/invites/the-token/accept')->assertNotFound();
    expect($this->shed->people()->count())->toBe(2);
});

test('joining again after the answer got lost gives the shed again', function () {
    ($this->invite)();
    actingAs($this->guest);
    $first = postJson('/api/invites/the-token/accept')->assertOk();

    expect(postJson('/api/invites/the-token/accept')->assertOk()->json())->toBe($first->json());
});

test('somebody who is already in the shed keeps their role and leaves the link for another', function () {
    ($this->invite)();

    actingAs($this->owner)->postJson('/api/invites/the-token/accept')->assertOk()->assertJsonPath('shed.role', 'owner');
    getJson('/api/invites/the-token')->assertOk();

    actingAs($this->guest)->postJson('/api/invites/the-token/accept')->assertOk();
});

test('a removed person cannot come back with the old link', function () {
    ($this->invite)();
    actingAs($this->guest)->postJson('/api/invites/the-token/accept')->assertOk();
    $this->shed->people()->detach($this->guest);

    postJson('/api/invites/the-token/accept')->assertNotFound();
});
