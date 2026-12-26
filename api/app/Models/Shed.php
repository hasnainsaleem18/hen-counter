<?php

namespace App\Models;

use App\Enums\Role;
use Database\Factories\ShedFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Auth;

/**
 * @property string $id Made on the phone.
 * @property string $name
 * @property int $rev Goes up by one with every applied change.
 * @property-read int $people_count
 * @property-read Membership $membership Only when the shed was reached through a person.
 */
#[Fillable(['name'])]
class Shed extends Model
{
    /** @use HasFactory<ShedFactory> */
    use HasFactory;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @return BelongsToMany<User, $this, Membership, 'membership'> */
    public function people(): BelongsToMany
    {
        return $this->belongsToMany(User::class)
            ->using(Membership::class)
            ->as('membership')
            ->withPivot('role')
            ->withTimestamps()
            ->orderByPivot('created_at')
            ->orderBy('users.id');
    }

    /** @return HasMany<Record, $this> */
    public function records(): HasMany
    {
        return $this->hasMany(Record::class);
    }

    /** @return HasMany<LogLine, $this> */
    public function log(): HasMany
    {
        return $this->hasMany(LogLine::class);
    }

    public function roleOf(User $user): ?Role
    {
        return $this->people()->find($user->id)?->membership->role;
    }

    /** An address with a shed in it only works for the people of that shed. For anybody else the shed does not exist. */
    public function resolveRouteBinding($value, $field = null): ?self
    {
        return Auth::user()?->sheds()->whereKey($value)->first();
    }
}
