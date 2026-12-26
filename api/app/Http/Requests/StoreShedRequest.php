<?php

namespace App\Http\Requests;

class StoreShedRequest extends ShedRequest
{
    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return ['id' => ['required', 'uuid'], ...parent::rules()];
    }
}
