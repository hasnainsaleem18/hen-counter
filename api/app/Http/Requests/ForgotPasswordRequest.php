<?php

namespace App\Http\Requests;

class ForgotPasswordRequest extends AccountRequest
{
    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return ['email' => self::EMAIL];
    }
}
