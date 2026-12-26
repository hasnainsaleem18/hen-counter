<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;

/** What the four account forms have in common. */
abstract class AccountRequest extends FormRequest
{
    /** PostgreSQL cannot store a zero byte, and nobody types the others. */
    protected const string NO_CONTROL_CHARACTERS = 'not_regex:/\p{Cc}/u';

    protected const array EMAIL = ['bail', 'required', 'string', 'max:255', 'email:filter'];

    /** Any 8 characters will do. The hash only reads 72 bytes, so a longer password would promise more than it gives. */
    protected const array NEW_PASSWORD = ['bail', 'required', 'string', 'min:8', 'max:72', self::NO_CONTROL_CHARACTERS];

    protected function prepareForValidation(): void
    {
        $email = $this->input('email');

        if (is_string($email)) {
            $this->merge(['email' => Str::lower($email)]);
        }
    }

    /** @return array<string, string> the first one that fits is used, so a form puts its own before these */
    public function messages(): array
    {
        return [
            'email.required' => 'Type your email address.',
            'email.*' => 'This is not an email address.',
            'password.required' => 'Choose a password.',
            'password.min' => 'Use at least 8 characters.',
            'password.max' => 'Use at most 72 characters.',
            'password.*' => 'This password has a character that does not work here.',
        ];
    }
}
