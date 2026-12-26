<?php

namespace App\Http\Controllers;

use App\Http\Requests\ShedRequest;
use App\Http\Requests\StoreShedRequest;
use App\Http\Resources\ShedResource;
use App\Models\Shed;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class ShedController
{
    public function store(StoreShedRequest $request, #[CurrentUser] User $user): JsonResponse
    {
        $id = $request->string('id')->value();

        // The phone made the id. When it is there already, it is the same shed sent twice, or somebody else's.
        $isNew = DB::table('sheds')->insertOrIgnore([
            'id' => $id, 'user_id' => $user->id, 'name' => $request->string('name')->value(),
            'created_at' => now(), 'updated_at' => now(),
        ]) === 1;

        // Looked up among the person's own sheds, so somebody else's is not found.
        return response()->json(['shed' => new ShedResource($user->sheds()->findOrFail($id))], $isNew ? 201 : 200);
    }

    public function update(ShedRequest $request, Shed $shed): JsonResponse
    {
        $shed->update($request->validated());

        return response()->json(['shed' => new ShedResource($shed)]);
    }
}
