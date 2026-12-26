<?php

namespace App\Policies;

use App\Enums\Role;
use App\Models\Shed;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * What a person may do in a shed they belong to. A stranger never gets this far: for them the shed is not found.
 * Records are not here: a sync is open to every member, and answers change by change what was not allowed.
 */
class ShedPolicy
{
    public function update(User $user, Shed $shed): Response
    {
        return $shed->roleOf($user)?->canEdit()
            ? Response::allow()
            : Response::deny('You can look at this shed, but not change it.');
    }

    public function invite(User $user, Shed $shed): Response
    {
        return $this->ownerOnly($user, $shed);
    }

    public function changeRole(User $user, Shed $shed, User $person): Response
    {
        $isOwner = $this->ownerOnly($user, $shed);

        return $isOwner->allowed() && $person->is($user)
            ? Response::deny('The owner of a shed cannot change.')
            : $isOwner;
    }

    public function removePerson(User $user, Shed $shed, User $person): Response
    {
        if ($person->isNot($user)) {
            return $this->ownerOnly($user, $shed);
        }

        return $shed->roleOf($user) === Role::Owner
            ? Response::deny('The owner cannot leave the shed.')
            : Response::allow();
    }

    private function ownerOnly(User $user, Shed $shed): Response
    {
        return $shed->roleOf($user) === Role::Owner
            ? Response::allow()
            : Response::deny('Only the owner can do this.');
    }
}
