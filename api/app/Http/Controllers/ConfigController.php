<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;

class ConfigController
{
    public function __invoke(): JsonResponse
    {
        return response()->json(['mail' => config()->boolean('mail.on')]);
    }
}
