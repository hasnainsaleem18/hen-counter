<?php

namespace App\Http\Controllers;

use App\Actions\SyncShed;
use App\Http\Requests\SyncRequest;
use App\Http\Resources\LogLineResource;
use App\Http\Resources\RecordResource;
use App\Models\Shed;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;

class SyncController
{
    public function __invoke(SyncRequest $request, Shed $shed, #[CurrentUser] User $user, SyncShed $syncShed): JsonResponse
    {
        $answer = $syncShed($shed, $user, $request->cursor(), $request->changes());

        return response()->json([
            ...$answer,
            'records' => RecordResource::collection($answer['records']),
            'log' => LogLineResource::collection($answer['log']),
        ]);
    }
}
