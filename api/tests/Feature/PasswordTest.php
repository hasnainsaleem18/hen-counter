<?php

use App\Models\User;
use Carbon\CarbonInterval;
use Database\Factories\UserFactory;
use Illuminate\Mail\Transport\ArrayTransport;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Sleep;
use Symfony\Component\Mailer\Exception\TransportException;
use Symfony\Component\Mime\Email;

use function Pest\Laravel\postJson;
use function Pest\Laravel\travel;

beforeEach(fn () => Sleep::fake());

/** @return list<Email> */
function sentEmails(): array
{
    $transport = Mail::mailer()->getSymfonyTransport();
    assert($transport instanceof ArrayTransport);

    return $transport->messages()->map(fn ($sent) => $sent->getOriginalMessage())->values()->all();
}

test('the link in the email opens the page where a new password is chosen', function () {
    User::factory()->create(['email' => 'sara@example.com']);

    postJson('/api/forgot-password', ['email' => 'Sara@example.com'])->assertOk();

    [$email] = sentEmails();
    $body = (string) $email->getTextBody();
    expect($email->getTo()[0]->getAddress())->toBe('sara@example.com')
        ->and($email->getHtmlBody())->toBeNull()
        ->and($body)->toMatch('~^https://hens\.example\.com/reset\?token=\w+&email=sara%40example\.com$~m');

    preg_match('/token=(\w+)/', $body, $found);
    postJson('/api/reset-password', ['token' => $found[1], 'email' => 'sara@example.com', 'password' => 'white hens'])->assertOk();
    postJson('/api/login', ['email' => 'sara@example.com', 'password' => 'white hens'])->assertOk();
});

test('nobody can find out which emails have an account', function () {
    User::factory()->create(['email' => 'sara@example.com']);

    $known = postJson('/api/forgot-password', ['email' => 'sara@example.com'])->assertOk();
    $again = postJson('/api/forgot-password', ['email' => 'sara@example.com'])->assertOk();
    $unknown = postJson('/api/forgot-password', ['email' => 'ali@example.com'])->assertOk();

    expect($unknown->json())->toBe($known->json())
        ->and($again->json())->toBe($known->json())
        ->and(sentEmails())->toHaveCount(1);
});

test('the answer always takes as long as sending an email, so the time does not tell either', function () {
    User::factory()->create(['email' => 'sara@example.com']);
    $slept = 0.0;
    Sleep::whenFakingSleep(function (CarbonInterval $time) use (&$slept): void {
        $slept += $time->totalSeconds;
    });

    foreach (['sara@example.com', 'ali@example.com'] as $email) {
        $slept = 0.0;
        postJson('/api/forgot-password', ['email' => $email])->assertOk();
        expect($slept)->toBeGreaterThan(1.5);
    }
});

test('a mail server that is down does not tell either', function () {
    User::factory()->create(['email' => 'sara@example.com']);
    Mail::shouldReceive('raw')->once()->andThrow(new TransportException('refused'));

    postJson('/api/forgot-password', ['email' => 'sara@example.com'])->assertOk();
});

test('without a mail server nothing is made or sent', function () {
    config(['mail.on' => false]);
    User::factory()->create(['email' => 'sara@example.com']);

    postJson('/api/forgot-password', ['email' => 'sara@example.com'])->assertOk();

    expect(sentEmails())->toBeEmpty()->and(DB::table('password_reset_tokens')->count())->toBe(0);
});

test('a new password signs the account out everywhere', function () {
    $sara = User::factory()->create(['email' => 'sara@example.com']);
    User::factory()->create(['email' => 'ali@example.com']);
    [$phone, $laptop, $ali] = array_map(
        fn (string $email) => browser()->postJson('/api/login', ['email' => $email, 'password' => UserFactory::PASSWORD])
            ->assertOk()->getCookie('hen_counter_session')?->getValue(),
        ['sara@example.com', 'sara@example.com', 'ali@example.com'],
    );

    $body = ['token' => Password::createToken($sara), 'email' => 'sara@example.com', 'password' => 'white hens'];
    browser()->postJson('/api/reset-password', $body)->assertOk();

    browser($phone)->getJson('/api/me')->assertUnauthorized();
    browser($laptop)->getJson('/api/me')->assertUnauthorized();
    browser($ali)->getJson('/api/me')->assertOk();
});

test('a link works once, for one hour, for its own email', function () {
    $sara = User::factory()->create(['email' => 'sara@example.com']);
    User::factory()->create(['email' => 'ali@example.com']);
    $token = Password::createToken($sara);
    $try = fn (string $token, string $email) => postJson('/api/reset-password', ['token' => $token, 'email' => $email, 'password' => 'white hens']);
    $refused = ['message' => 'This link does not work any more. Ask for a new one.', 'errors' => ['token' => ['This link does not work any more. Ask for a new one.']]];

    $try('made-up', 'sara@example.com')->assertStatus(422)->assertExactJson($refused);
    $try($token, 'ali@example.com')->assertStatus(422)->assertExactJson($refused);
    $try($token, 'nobody@example.com')->assertStatus(422)->assertExactJson($refused);

    travel(61)->minutes();
    $try($token, 'sara@example.com')->assertStatus(422)->assertExactJson($refused);
    expect(Hash::check(UserFactory::PASSWORD, $sara->refresh()->password))->toBeTrue();

    $token = Password::createToken($sara);
    $try($token, 'sara@example.com')->assertOk();
    $try($token, 'sara@example.com')->assertStatus(422)->assertExactJson($refused);
});

test('a new password follows the same rules', function () {
    $token = Password::createToken(User::factory()->create(['email' => 'sara@example.com']));

    postJson('/api/reset-password', ['token' => $token, 'email' => 'sara@example.com', 'password' => 'short'])
        ->assertStatus(422)->assertJsonPath('errors.password', ['Use at least 8 characters.']);
});
