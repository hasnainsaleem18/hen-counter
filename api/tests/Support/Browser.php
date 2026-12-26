<?php

namespace Tests\Support;

use App\Models\User;
use Database\Factories\UserFactory;
use GuzzleHttp\Client;
use GuzzleHttp\Cookie\CookieJar;
use GuzzleHttp\Handler\CurlMultiHandler;
use GuzzleHttp\HandlerStack;
use GuzzleHttp\Promise\PromiseInterface;
use Psr\Http\Message\ResponseInterface;

/** Somebody's browser at the live server. It keeps its own cookies and sends the XSRF token the way the web app does. */
final class Browser
{
    private static ?CurlMultiHandler $network = null;

    private readonly Client $client;

    private readonly CookieJar $cookies;

    public function __construct()
    {
        self::$network ??= new CurlMultiHandler;
        $this->cookies = new CookieJar;
        $this->client = new Client([
            'handler' => HandlerStack::create(self::$network),
            'base_uri' => LiveServer::url(),
            'cookies' => $this->cookies,
            'http_errors' => false,
            'timeout' => 30,
        ]);
    }

    public static function of(User $user): self
    {
        $browser = new self;
        $browser->send('GET', '/api/sanctum/csrf-cookie')->wait();
        $browser->send('POST', '/api/login', ['email' => $user->email, 'password' => UserFactory::PASSWORD])->wait();

        return $browser;
    }

    /**
     * @param  array<string, mixed>  $body
     * @param  array<string, string>|null  $headers  null for the XSRF token from the cookie
     */
    public function send(string $method, string $path, array $body = [], ?array $headers = null): PromiseInterface
    {
        $token = $this->cookies->getCookieByName('XSRF-TOKEN')?->getValue();

        return $this->client->requestAsync($method, $path, [
            'json' => $body,
            'headers' => ['Accept' => 'application/json', ...$headers ?? ['X-XSRF-TOKEN' => urldecode((string) $token)]],
        ]);
    }

    /** Lets requests that are on their way move on, without waiting for their answers. */
    public static function tick(): void
    {
        self::$network?->tick();
    }

    /** @return array<string, mixed> */
    public static function json(ResponseInterface $response): array
    {
        return json_decode((string) $response->getBody(), true, flags: JSON_THROW_ON_ERROR);
    }
}
