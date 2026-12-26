<?php

namespace App\Http\Requests;

class ResetPasswordRequest extends AccountRequest
{
    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return ['token' => ['required', 'string'], 'email' => self::EMAIL, 'password' => self::NEW_PASSWORD];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return ['token.*' => 'Open the link from the email again.', ...parent::messages()];
    }
}
