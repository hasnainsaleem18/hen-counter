<?php

namespace App\Http\Controllers;

use App\Http\Requests\ResetPasswordRequest;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\ValidationException;

class ResetPasswordController
{
    public function __invoke(ResetPasswordRequest $request): JsonResponse
    {
        $status = Password::reset($request->validated(), function (User $user, string $password): void {
            $user->update(['password' => $password]);

            // Whoever knew the old password is out.
            DB::table('sessions')->where('user_id', $user->id)->delete();
        });

        if ($status !== Password::PasswordReset) {
            throw ValidationException::withMessages(['token' => 'This link does not work any more. Ask for a new one.']);
        }

        return response()->json(['message' => 'Your new password is saved. Sign in with it.']);
    }
}
