<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use PDOException;

class HealthController
{
    public function __invoke(): JsonResponse
    {
        try {
            DB::select('select 1');
        } catch (PDOException $e) {
            report($e);

            return response()->json(['ok' => false], 503);
        }

        return response()->json(['ok' => true]);
    }
}
