<?php

namespace App\Http\Requests;

use App\Enums\Role;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class RoleRequest extends FormRequest
{
    /** @return array<string, list<string|ValidationRule>> */
    public function rules(): array
    {
        return ['role' => ['required', Rule::enum(Role::class)->except(Role::Owner)]];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return ['role' => 'Choose whether this person can change things or only look.'];
    }

    public function role(): Role
    {
        return Role::from($this->string('role')->value());
    }
}
