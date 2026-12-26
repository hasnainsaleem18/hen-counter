<?php

namespace App\Http\Controllers;

use App\Http\Requests\ForgotPasswordRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Timebox;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;

class ForgotPasswordController
{
    /** Longer than sending an email usually takes, so the time of the answer does not tell whether one was sent. */
    private const int ANSWER_AFTER_MICROSECONDS = 2_000_000;

    public function __invoke(ForgotPasswordRequest $request, Timebox $timebox): JsonResponse
    {
        if (config()->boolean('mail.on')) {
            $timebox->call(fn () => $this->send($request->string('email')->value()), self::ANSWER_AFTER_MICROSECONDS);
        }

        return response()->json(['message' => 'If this email has an account, a link is on its way.']);
    }

    private function send(string $email): void
    {
        try {
            Password::sendResetLink(['email' => $email]);
        } catch (TransportExceptionInterface $e) {
            report($e);
        }
    }
}
