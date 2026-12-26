<?php

use App\Enums\Role;
use App\Models\Shed;
use App\Models\User;
use Database\Factories\UserFactory;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Process;
use Symfony\Component\HttpFoundation\Cookie;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\assertAuthenticatedAs;
use function Pest\Laravel\assertGuest;
use function Pest\Laravel\freezeSecond;
use function Pest\Laravel\getJson;
use function Pest\Laravel\postJson;
use function Pest\Laravel\travel;

const SARA = ['name' => 'Sara', 'email' => 'sara@example.com', 'password' => 'brown hens'];

test('making an account signs the person in', function () {
    $answer = postJson('/api/register', SARA)->assertCreated();
    $user = User::sole();

    $answer->assertExactJson(['user' => ['id' => $user->id, 'name' => 'Sara', 'email' => 'sara@example.com']]);
    assertAuthenticatedAs($user);
    expect(Hash::check('brown hens', $user->password))->toBeTrue();
});

test('spaces around the name and email, and capitals in the email, do not matter', function () {
    postJson('/api/register', ['name' => '  Sara ', 'email' => ' Sara@Example.COM ', 'password' => 'brown hens'])
        ->assertCreated()
        ->assertJsonPath('user.name', 'Sara')
        ->assertJsonPath('user.email', 'sara@example.com');
});

test('an email has one account, however it is typed', function () {
    User::factory()->create(['email' => 'sara@example.com']);

    postJson('/api/register', ['email' => 'SARA@example.com'] + SARA)
        ->assertStatus(422)
        ->assertJsonPath('errors.email', ['This email already has an account. Sign in instead.']);

    expect(User::count())->toBe(1);
});

test('what an account needs', function (array $wrong, string $field) {
    postJson('/api/register', $wrong + SARA)->assertStatus(422)->assertJsonValidationErrorFor($field);

    assertGuest();
    expect(User::count())->toBe(0);
})->with([
    'no name' => [['name' => ''], 'name'],
    'only spaces as name' => [['name' => '   '], 'name'],
    'a very long name' => [['name' => str_repeat('a', 101)], 'name'],
    'a name that is not text' => [['name' => ['a']], 'name'],
    'a name with a zero byte' => [['name' => "Sa\0ra"], 'name'],
    'no email' => [['email' => ''], 'email'],
    'not an email' => [['email' => 'sara'], 'email'],
    'an email that is not text' => [['email' => ['a@example.com']], 'email'],
    'a very long email' => [['email' => str_repeat('a', 250).'@example.com'], 'email'],
    'a short password' => [['password' => '1234567'], 'password'],
    'a password that is not text' => [['password' => ['12345678']], 'password'],
    'a password with a zero byte' => [['password' => "brown\0hens"], 'password'],
    'a password longer than the hash can use' => [['password' => str_repeat('a', 73)], 'password'],
]);

test('any eight characters are a password', function (string $password) {
    postJson('/api/register', ['password' => $password] + SARA)->assertCreated();
    expect(Hash::check($password, User::sole()->password))->toBeTrue();
})->with(['12345678', 'مرغی مرغی', 'a      b']);

test('signing in', function () {
    $user = User::factory()->create(['email' => 'sara@example.com']);

    postJson('/api/login', ['email' => ' Sara@example.com', 'password' => UserFactory::PASSWORD])
        ->assertOk()
        ->assertExactJson(['user' => ['id' => $user->id, 'name' => $user->name, 'email' => 'sara@example.com']]);

    assertAuthenticatedAs($user);
});

test('a wrong password and an unknown email get the same answer', function () {
    User::factory()->create(['email' => 'sara@example.com']);

    $wrongPassword = postJson('/api/login', ['email' => 'sara@example.com', 'password' => 'white hens'])->assertStatus(422);
    $unknownEmail = postJson('/api/login', ['email' => 'ali@example.com', 'password' => 'white hens'])->assertStatus(422);

    expect($wrongPassword->json())->toBe([
        'message' => 'The email or the password is wrong.',
        'errors' => ['email' => ['The email or the password is wrong.']],
    ])->and($unknownEmail->json())->toBe($wrongPassword->json());
    assertGuest();
});

/** Signs in with a new browser and gives its session cookie. */
function signInFresh(string $email): Cookie
{
    $cookie = browser()->postJson('/api/login', ['email' => $email, 'password' => UserFactory::PASSWORD])
        ->assertOk()->getCookie('hen_counter_session');
    assert($cookie !== null);

    return $cookie;
}

test('signing in gives a new session, so a session id planted before is worthless', function () {
    User::factory()->create(['email' => 'sara@example.com']);
    $planted = browser()->get('/api/sanctum/csrf-cookie')->getCookie('hen_counter_session')?->getValue();

    $after = browser($planted)
        ->postJson('/api/login', ['email' => 'sara@example.com', 'password' => UserFactory::PASSWORD])
        ->assertOk()->getCookie('hen_counter_session')?->getValue();

    expect($after)->not->toBe($planted);
    browser($planted)->getJson('/api/me')->assertUnauthorized();
    browser($after)->getJson('/api/me')->assertOk();
});

test('signing out ends this session and no other', function () {
    User::factory()->create(['email' => 'sara@example.com']);
    [$phone, $laptop] = [signInFresh('sara@example.com')->getValue(), signInFresh('sara@example.com')->getValue()];

    browser($phone)->postJson('/api/logout')->assertNoContent();

    browser($phone)->getJson('/api/me')->assertUnauthorized();
    browser($laptop)->getJson('/api/me')->assertOk();
});

test('a session lasts 60 days from the last visit', function () {
    freezeSecond();
    User::factory()->create(['email' => 'sara@example.com']);
    $cookie = signInFresh('sara@example.com');

    expect($cookie->isHttpOnly())->toBeTrue()
        ->and($cookie->getSameSite())->toBe('lax')
        ->and($cookie->getExpiresTime())->toBe(now()->addDays(60)->getTimestamp());

    travel(59)->days();
    browser($cookie->getValue())->getJson('/api/me')->assertOk();
    travel(59)->days();
    $later = browser($cookie->getValue())->getJson('/api/me')->assertOk()->getCookie('hen_counter_session');
    expect($later?->getExpiresTime())->toBe(now()->addDays(60)->getTimestamp());
    travel(61)->days();
    browser($cookie->getValue())->getJson('/api/me')->assertUnauthorized();
});

test('the sign-in cookies only travel over https on the real site', function (string $env, string $secure) {
    $shown = Process::path(base_path())->env(['APP_ENV' => $env])->run([PHP_BINARY, 'artisan', 'config:show', 'session.secure']);

    expect($shown->output())->toContain($secure);
})->with([['production', 'true'], ['local', 'false']]);

test('me gives the person and every shed they can open', function () {
    $sara = User::factory()->create();
    $ali = User::factory()->create();
    Shed::factory()->ownedBy($ali)->create(['name' => 'Not hers']);
    Carbon::setTestNow('2026-12-01 10:00:00');
    $own = Shed::factory()->ownedBy($sara)->with($ali, Role::Editor)->create(['name' => 'Back shed']);
    Carbon::setTestNow('2026-12-02 10:00:00');
    $joined = Shed::factory()->ownedBy($ali)->with($sara, Role::Viewer)->create(['name' => 'Big shed']);

    actingAs($sara)->getJson('/api/me')->assertOk()->assertExactJson([
        'user' => ['id' => $sara->id, 'name' => $sara->name, 'email' => $sara->email],
        'sheds' => [
            ['id' => $own->id, 'name' => 'Back shed', 'role' => 'owner', 'people' => 2],
            ['id' => $joined->id, 'name' => 'Big shed', 'role' => 'viewer', 'people' => 2],
        ],
    ]);
});

test('me asks the database the same number of questions for one shed and for many', function () {
    $count = function (int $sheds): int {
        $user = User::factory()->create();
        Shed::factory()->count($sheds)->ownedBy($user)->create();
        actingAs($user)->getJson('/api/me');
        DB::enableQueryLog();
        DB::flushQueryLog();
        getJson('/api/me')->assertOk()->assertJsonCount($sheds, 'sheds');

        return count(DB::getQueryLog());
    };

    expect($count(12))->toBe($count(1));
});
