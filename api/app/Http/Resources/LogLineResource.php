<?php

namespace App\Http\Resources;

use App\Models\LogLine;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin LogLine */
class LogLineResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'record' => $this->record_id,
            'action' => $this->action,
            'before' => $this->before,
            'after' => $this->after,
            'undoes' => $this->undoes,
            'by' => $this->user_id,
            'by_name' => $this->user?->name,
            'at' => $this->at,
            'rev' => $this->rev,
        ];
    }
}
