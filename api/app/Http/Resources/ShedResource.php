<?php

namespace App\Http\Resources;

use App\Models\Shed;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A shed as one person sees it, so it has to come from that person's sheds.
 *
 * @mixin Shed
 */
class ShedResource extends JsonResource
{
    /** @return array{id: string, name: string, role: string, people: int} */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'role' => $this->membership->role->value,
            'people' => $this->people_count,
        ];
    }
}
