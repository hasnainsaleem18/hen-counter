<?php

namespace App\Models;

use App\Enums\Role;
use Illuminate\Database\Eloquent\Relations\Pivot;

/**
 * One person in one shed.
 *
 * @property Role $role
 */
class Membership extends Pivot
{
    protected $table = 'shed_user';

    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['role' => Role::class];
    }
}
