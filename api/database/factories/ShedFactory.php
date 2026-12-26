<?php

namespace Database\Factories;

use App\Enums\Role;
use App\Models\Shed;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/** @extends Factory<Shed> */
class ShedFactory extends Factory
{
    public function definition(): array
    {
        return [
            'id' => (string) Str::uuid(),
            'name' => fake()->randomElement(['Back shed', 'Big shed', 'Garden shed']),
        ];
    }

    public function ownedBy(User $owner): static
    {
        return $this->with($owner, Role::Owner);
    }

    public function with(User $person, Role $role): static
    {
        return $this->hasAttached($person, ['role' => $role], 'people');
    }
}
