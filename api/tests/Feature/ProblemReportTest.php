<?php

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Sentry\ClientBuilder;
use Sentry\Event;
use Sentry\Options;
use Sentry\SentrySdk;
use Sentry\Serializer\PayloadSerializer;
use Sentry\Transport\Result;
use Sentry\Transport\ResultStatus;
use Sentry\Transport\TransportInterface;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\getJson;
use function Pest\Laravel\postJson;

/** Everything that would go to Sentry, as the text that would leave the server. */
function sentToSentry(): ArrayObject
{
    $sent = new ArrayObject;
    // Sentry also gets a few lines of the code around a problem. Here that would be this file, with its made-up names.
    config(['sentry.dsn' => 'https://key@sentry.example.com/1', 'sentry.context_lines' => null]);
    $builder = app(ClientBuilder::class);
    $builder->setTransport(new class($sent, $builder->getOptions()) implements TransportInterface
    {
        public function __construct(private ArrayObject $sent, private Options $options) {}

        public function send(Event $event): Result
        {
            $this->sent[] = (new PayloadSerializer($this->options))->serialize($event);

            return new Result(ResultStatus::success(), $event);
        }

        public function close(?int $timeout = null): Result
        {
            return new Result(ResultStatus::success());
        }
    });
    SentrySdk::getCurrentHub()->bindClient($builder->getClient());

    return $sent;
}

test('a problem is told with its place in the code, and without anything about the person', function () {
    $sent = sentToSentry();
    Route::middleware('web')->post('/api/sheds/{shed}/broken', function () {
        throw new RuntimeException('Could not write to sara@example.com');
    });

    actingAs(User::factory()->create(['name' => 'Sara Private', 'email' => 'sara@example.com']))
        ->withHeaders(['X-Forwarded-For' => '203.0.113.9', 'User-Agent' => 'Secret phone'])
        ->postJson('/api/sheds/shed-of-sara/broken?token=hidden', ['name' => 'Sara Private', 'password' => 'hen-house-9'])
        ->assertStatus(500);

    expect($sent)->toHaveCount(1)
        ->and($sent[0])->toContain('RuntimeException', 'Could not write to [email]', 'ProblemReportTest.php', '{shed}')
        ->not->toContain('Sara', 'sara', 'hidden', 'hen-house-9', '203.0.113.9', 'Secret phone', gethostname());
});

test('the row that PostgreSQL repeats is left out', function (?string $email, string $code) {
    $sent = sentToSentry();
    User::factory()->create(['email' => 'sara@example.com']);
    Route::get('/api/broken', fn () => DB::table('users')->insert(
        ['id' => fake()->uuid(), 'name' => 'Sara Private', 'email' => $email, 'password' => 'hashed-secret'],
    ));

    getJson('/api/broken')->assertStatus(500);

    expect($sent)->toHaveCount(1)
        ->and($sent[0])->toContain($code, 'insert into')
        ->not->toContain('DETAIL', 'Sara', 'sara', 'hashed-secret');
})->with([
    'the email is there already' => ['sara@example.com', 'SQLSTATE[23505]'],
    'the email is missing' => [null, 'SQLSTATE[23502]'],
]);

test('what a person can do wrong is not a problem of the server', function () {
    $sent = sentToSentry();

    getJson('/api/me')->assertUnauthorized();
    getJson('/api/nothing')->assertNotFound();
    postJson('/api/login', ['email' => 'sara@example.com', 'password' => 'wrong'])->assertStatus(422);

    expect($sent)->toHaveCount(0);
});

test('without an address nothing is sent', function () {
    expect(config('sentry.dsn'))->toBeEmpty()
        ->and(SentrySdk::getCurrentHub()->getClient()?->getOptions()->getDsn())->toBeNull();
});
