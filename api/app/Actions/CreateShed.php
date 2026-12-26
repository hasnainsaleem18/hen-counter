<?php

namespace App\Actions;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class CreateShed
{
    /**
     * Makes a shed with the id that the phone gave it.
     *
     * @return bool false when the id was there already. That is the same shed sent twice, or somebody else's.
     */
    public function __invoke(User $owner, string $id, string $name): bool
    {
        return DB::transaction(function () use ($owner, $id, $name): bool {
            $isNew = DB::table('sheds')->insertOrIgnore([
                'id' => $id, 'name' => $name, 'created_at' => now(), 'updated_at' => now(),
            ]) === 1;

            if ($isNew) {
                $owner->sheds()->attach($id, ['role' => Role::Owner]);
            }

            return $isNew;
        });
    }
}
