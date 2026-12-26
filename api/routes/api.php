<?php

use App\Http\Controllers\ConfigController;
use App\Http\Controllers\ForgotPasswordController;
use App\Http\Controllers\HealthController;
use App\Http\Controllers\InviteController;
use App\Http\Controllers\MeController;
use App\Http\Controllers\PeopleController;
use App\Http\Controllers\RegisterController;
use App\Http\Controllers\ResetPasswordController;
use App\Http\Controllers\SessionController;
use App\Http\Controllers\ShedController;
use App\Http\Controllers\SyncController;
use Illuminate\Support\Facades\Route;

// Every address here starts with /api. The sign-in cookie, /api/sanctum/csrf-cookie, comes from Sanctum.

// The same for everybody, so without a session.
Route::get('/health', HealthController::class);
Route::get('/config', ConfigController::class);
Route::get('/invites/{token}', [InviteController::class, 'show']);

Route::middleware('web')->group(function (): void {
    Route::post('/register', RegisterController::class)->middleware('throttle:register');
    Route::post('/login', [SessionController::class, 'store'])->middleware('throttle:sign-in');
    Route::post('/forgot-password', ForgotPasswordController::class)->middleware('throttle:forgot-password');
    Route::post('/reset-password', ResetPasswordController::class);

    Route::middleware('auth')->whereUuid(['shed', 'person'])->group(function (): void {
        Route::post('/logout', [SessionController::class, 'destroy']);
        Route::get('/me', MeController::class);

        Route::post('/sheds', [ShedController::class, 'store']);
        Route::patch('/sheds/{shed}', [ShedController::class, 'update'])->can('update', 'shed');
        Route::post('/sheds/{shed}/sync', SyncController::class)->middleware('throttle:sync');

        Route::get('/sheds/{shed}/people', [PeopleController::class, 'index']);
        Route::scopeBindings()->group(function (): void {
            Route::patch('/sheds/{shed}/people/{person}', [PeopleController::class, 'update'])
                ->can('changeRole', ['shed', 'person']);
            Route::delete('/sheds/{shed}/people/{person}', [PeopleController::class, 'destroy'])
                ->can('removePerson', ['shed', 'person']);
        });

        Route::post('/sheds/{shed}/invites', [InviteController::class, 'store'])->can('invite', 'shed');
        Route::post('/invites/{token}/accept', [InviteController::class, 'accept']);
    });
});
