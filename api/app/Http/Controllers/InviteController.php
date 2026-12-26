<?php

namespace App\Http\Controllers;

use App\Actions\AcceptInvite;
use App\Http\Requests\RoleRequest;
use App\Http\Resources\ShedResource;
use App\Models\Invite;
use App\Models\Shed;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Str;

class InviteController
{
    private const int DAYS = 7;

    public function store(RoleRequest $request, Shed $shed, #[CurrentUser] User $user): JsonResponse
    {
        $token = Str::random(43);
        $invite = Invite::create([
            'shed_id' => $shed->id,
            'invited_by' => $user->id,
            'role' => $request->role(),
            'token_hash' => Invite::hash($token),
            'expires_at' => now()->addDays(self::DAYS),
        ]);

        return response()->json(['token' => $token, 'expires_at' => $invite->expires_at->getTimestampMs()], 201);
    }

    public function show(string $token): JsonResponse
    {
        $invite = Invite::with(['shed', 'inviter'])->where('token_hash', Invite::hash($token))->first();
        abort_unless($invite?->isOpen() ?? false, 404);

        return response()->json([
            'shed' => $invite->shed->name,
            'from' => $invite->inviter->name,
            'role' => $invite->role,
        ]);
    }

    public function accept(string $token, #[CurrentUser] User $user, AcceptInvite $acceptInvite): JsonResponse
    {
        $shedId = $acceptInvite($user, $token);

        return response()->json(['shed' => new ShedResource($user->sheds()->findOrFail($shedId))]);
    }
}
