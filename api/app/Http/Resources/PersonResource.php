<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Somebody as the others in the shed see them: without their email address.
 *
 * @mixin User
 */
class PersonResource extends JsonResource
{
    /** @return array{id: string, name: string, role: string} */
    public function toArray(Request $request): array
    {
        return ['id' => $this->id, 'name' => $this->name, 'role' => $this->membership->role->value];
    }
}
