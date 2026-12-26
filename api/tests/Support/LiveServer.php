<?php

namespace Tests\Support;

use RuntimeException;
use Symfony\Component\Process\Process;

/** The app behind the web server of the real site, so that requests can really arrive at the same time. */
final class LiveServer
{
    private static ?Process $process = null;

    private static int $port = 0;

    public static function start(): void
    {
        self::$port = self::freePort();
        self::$process = new Process(
            ['frankenphp', 'run', '--config', dirname(__DIR__, 2).'/docker/Caddyfile', '--adapter', 'caddyfile'],
            env: ['PORT' => (string) self::$port],
        );
        self::$process->start();

        for ($try = 0; $try < 200; $try++) {
            if (@fsockopen('127.0.0.1', self::$port) !== false) {
                return;
            }
            usleep(50_000);
        }

        throw new RuntimeException('The test server did not start: '.self::$process->getErrorOutput());
    }

    public static function stop(): void
    {
        self::$process?->stop();
    }

    public static function url(): string
    {
        return 'http://127.0.0.1:'.self::$port;
    }

    private static function freePort(): int
    {
        $socket = stream_socket_server('tcp://127.0.0.1:0') ?: throw new RuntimeException('No free port.');
        $name = (string) stream_socket_get_name($socket, false);
        fclose($socket);

        return (int) substr($name, strrpos($name, ':') + 1);
    }
}
