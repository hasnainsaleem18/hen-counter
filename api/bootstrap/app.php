<?php

use App\Http\Middleware\ClearLeftovers;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Foundation\Http\Middleware\PreventRequestsDuringMaintenance;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Middleware\HandleCors;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Illuminate\Validation\ValidationException;
use Illuminate\View\Middleware\ShareErrorsFromSession;
use Sentry\Laravel\Integration;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(using: fn () => Route::prefix('api')->group(base_path('routes/api.php')))
    ->withMiddleware(function (Middleware $middleware): void {
        // Only the platform's own proxy can reach the server, and it overwrites these two headers.
        // Of an address list, the last one counts: it is the only one the visitor cannot make up.
        $middleware->trustProxies(at: '*', headers: Request::HEADER_X_FORWARDED_FOR | Request::HEADER_X_FORWARDED_PROTO);

        // The web app is on the same domain, so no other website is ever let in.
        $middleware->remove([HandleCors::class, PreventRequestsDuringMaintenance::class]);

        $middleware->web(append: [ClearLeftovers::class], remove: [ShareErrorsFromSession::class]);
        $middleware->redirectGuestsTo(null);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        Integration::handles($exceptions);

        $exceptions->shouldRenderJsonWhen(fn (): bool => true);

        // One text for everything that is not there, so that nobody learns what is there but not theirs.
        $exceptions->render(fn (NotFoundHttpException $e): JsonResponse => response()->json(['message' => 'Not found.'], 404));

        $exceptions->render(fn (AuthenticationException $e): JsonResponse => response()->json(['message' => 'Sign in first.'], 401));

        $exceptions->render(fn (ThrottleRequestsException $e): JsonResponse => response()->json(
            ['message' => 'Too many tries. Wait a minute, then try again.'], 429, $e->getHeaders(),
        ));

        $exceptions->render(fn (ValidationException $e): JsonResponse => response()->json(
            ['message' => $e->validator->errors()->first(), 'errors' => $e->errors()], $e->status,
        ));
    })
    ->create();
