<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Validation\ValidationException;

class RegisterRequest extends AccountRequest
{
    private const string TAKEN = 'This email already has an account. Sign in instead.';

    /** @return array<string, list<string|ValidationRule>> */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:100', self::NO_CONTROL_CHARACTERS],
            'email' => [...self::EMAIL, 'unique:users'],
            'password' => self::NEW_PASSWORD,
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'name.required' => 'Type your name.',
            'name.*' => 'Use a shorter name, with letters only.',
            'email.unique' => self::TAKEN,
            ...parent::messages(),
        ];
    }

    public function failBecauseTaken(): never
    {
        throw ValidationException::withMessages(['email' => self::TAKEN]);
    }
}
