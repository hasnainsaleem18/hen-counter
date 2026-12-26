<?php

namespace App\Http\Controllers;

use App\Http\Resources\ShedResource;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;

class MeController
{
    public function __invoke(#[CurrentUser] User $user): JsonResponse
    {
        return response()->json([
            'user' => new UserResource($user),
            'sheds' => ShedResource::collection($user->sheds()->get()),
        ]);
    }
}
