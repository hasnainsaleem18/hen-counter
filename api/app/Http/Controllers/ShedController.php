<?php

namespace App\Http\Controllers;

use App\Actions\CreateShed;
use App\Http\Requests\ShedRequest;
use App\Http\Requests\StoreShedRequest;
use App\Http\Resources\ShedResource;
use App\Models\Shed;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;

class ShedController
{
    public function store(StoreShedRequest $request, #[CurrentUser] User $user, CreateShed $createShed): JsonResponse
    {
        $isNew = $createShed($user, $request->string('id')->value(), $request->string('name')->value());

        return response()->json(
            ['shed' => new ShedResource($user->sheds()->findOrFail($request->string('id')->value()))],
            $isNew ? 201 : 200,
        );
    }

    public function update(ShedRequest $request, Shed $shed): JsonResponse
    {
        $shed->update($request->validated());

        return response()->json(['shed' => new ShedResource($shed)]);
    }
}
