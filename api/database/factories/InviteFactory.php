<?php

namespace Database\Factories;

use App\Enums\Role;
use App\Models\Invite;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/** @extends Factory<Invite> */
class InviteFactory extends Factory
{
    public function definition(): array
    {
        return [
            'role' => Role::Editor,
            'token_hash' => Invite::hash(Str::random(43)),
            'expires_at' => now()->addDays(7),
        ];
    }

    public function token(string $token): static
    {
        return $this->state(['token_hash' => Invite::hash($token)]);
    }
}
