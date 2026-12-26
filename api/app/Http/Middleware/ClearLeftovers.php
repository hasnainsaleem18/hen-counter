<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Lottery;
use Symfony\Component\HttpFoundation\Response;

/**
 * Laravel never deletes finished rate limits, and keeps the session of a visitor who did not sign in for as long as
 * any other. Robots leave many of both, so once in a while they are cleared after an answer was sent.
 */
class ClearLeftovers
{
    /** @param Closure(Request): Response $next */
    public function handle(Request $request, Closure $next): Response
    {
        return $next($request);
    }

    public function terminate(): void
    {
        Lottery::odds(1, 100)->winner($this->clear(...))->choose();
    }

    private function clear(): void
    {
        DB::table('cache')->where('expiration', '<', now()->getTimestamp())->delete();
        DB::table('sessions')->whereNull('user_id')->where('last_activity', '<', now()->subDay()->getTimestamp())->delete();
    }
}
