<?php

namespace App\Http\Resources;

use App\Models\Record;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Record */
class RecordResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            ...$this->snapshot()->toArray(),
            'by' => $this->user_id,
            'by_name' => $this->user?->name,
            'deleted' => $this->deleted,
            'rev' => $this->rev,
        ];
    }
}
