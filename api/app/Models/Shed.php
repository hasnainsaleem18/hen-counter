<?php

namespace App\Models;

use Database\Factories\ShedFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Auth;

/**
 * @property string $id Made on the phone.
 * @property string $user_id The one person who can open it.
 * @property string $name
 * @property int $rev Goes up by one with every applied change.
 * @property list<array{id: string, rev: int}> $restores Every time the database was brought back from a backup, and the rev
 *                                                       that the shed had in it. Oldest first.
 */
#[Fillable(['name'])]
class Shed extends Model
{
    /** @use HasFactory<ShedFactory> */
    use HasFactory;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $casts = ['restores' => 'array'];

    /** @return HasMany<Record, $this> */
    public function records(): HasMany
    {
        return $this->hasMany(Record::class);
    }

    /** An address with a shed in it only works for the owner. For anybody else the shed does not exist. */
    public function resolveRouteBinding($value, $field = null): ?self
    {
        return Auth::user()?->sheds()->whereKey($value)->first();
    }
}
