<?php

namespace Database\Factories;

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
            'user_id' => User::factory(),
            'name' => fake()->randomElement(['Back shed', 'Big shed', 'Garden shed']),
        ];
    }

    public function ownedBy(User $owner): static
    {
        return $this->state(['user_id' => $owner->id]);
    }
}
