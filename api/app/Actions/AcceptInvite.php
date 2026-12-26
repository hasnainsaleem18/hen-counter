<?php

namespace App\Actions;

use App\Models\Invite;
use App\Models\User;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

class AcceptInvite
{
    /**
     * Lets a person into the shed of an invite. The invite is locked, so it lets in one person even when two open it
     * at the same moment. Somebody who is in the shed already keeps their role and does not use the invite up.
     *
     * @return string the id of the shed
     *
     * @throws ModelNotFoundException<Invite> when the invite is unknown, used or too old
     */
    public function __invoke(User $user, #[SensitiveParameter] string $token): string
    {
        return DB::transaction(function () use ($user, $token): string {
            $invite = Invite::where('token_hash', Invite::hash($token))->lockForUpdate()->firstOrFail();

            if ($user->sheds()->whereKey($invite->shed_id)->exists()) {
                return $invite->shed_id;
            }

            if (! $invite->isOpen()) {
                throw (new ModelNotFoundException)->setModel(Invite::class);
            }

            $joined = DB::table('shed_user')->insertOrIgnore([
                'shed_id' => $invite->shed_id, 'user_id' => $user->id, 'role' => $invite->role->value,
                'created_at' => now(), 'updated_at' => now(),
            ]) === 1;

            // Not joined: another invite for the same person was a moment faster.
            if ($joined) {
                $invite->update(['used_at' => now()]);
            }

            return $invite->shed_id;
        });
    }
}
