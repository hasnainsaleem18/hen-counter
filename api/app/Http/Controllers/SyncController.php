<?php

namespace App\Http\Controllers;

use App\Actions\SyncShed;
use App\Http\Requests\SyncRequest;
use App\Http\Resources\RecordResource;
use App\Models\Shed;
use Illuminate\Http\JsonResponse;

class SyncController
{
    public function __invoke(SyncRequest $request, Shed $shed, SyncShed $syncShed): JsonResponse
    {
        $answer = $syncShed($shed, $request->cursor(), $request->changes());

        return response()->json([...$answer, 'records' => RecordResource::collection($answer['records'])]);
    }
}
