<?php

namespace App\Http\Controllers;

use App\Http\Requests\RoleRequest;
use App\Http\Resources\PersonResource;
use App\Models\Shed;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;

class PeopleController
{
    public function index(Shed $shed): JsonResponse
    {
        return response()->json(['people' => PersonResource::collection($shed->people()->get())]);
    }

    public function update(RoleRequest $request, Shed $shed, User $person): JsonResponse
    {
        $shed->people()->updateExistingPivot($person->id, ['role' => $request->role()]);

        return response()->json(['person' => new PersonResource($shed->people()->findOrFail($person->id))]);
    }

    public function destroy(Shed $shed, User $person): Response
    {
        $shed->people()->detach($person->id);

        return response()->noContent();
    }
}
