<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ShedRequest extends FormRequest
{
    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return ['name' => ['required', 'string', 'max:100', 'not_regex:/\p{Cc}/u']];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return ['name.required' => 'Give the shed a name.', 'name.*' => 'Use a shorter name, with letters only.'];
    }
}
