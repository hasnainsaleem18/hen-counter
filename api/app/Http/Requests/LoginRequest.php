<?php

namespace App\Http\Requests;

class LoginRequest extends AccountRequest
{
    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return ['email' => self::EMAIL, 'password' => ['required', 'string']];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return ['password.*' => 'Type your password.', ...parent::messages()];
    }
}
