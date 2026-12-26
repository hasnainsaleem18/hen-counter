<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Mail\Message;
use Illuminate\Support\Facades\Mail;
use SensitiveParameter;

/**
 * @property string $id
 * @property string $name
 * @property string $email
 * @property string $password
 * @property-read Membership $membership Only when the person was reached through a shed.
 */
#[Fillable(['name', 'email', 'password'])]
#[Hidden(['password'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, HasUuids;

    /** Sessions last 60 days, so there is no separate "remember me". */
    protected $rememberTokenName = '';

    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['password' => 'hashed'];
    }

    /**
     * The sheds this person can open, each with the person's role and how many people it has.
     *
     * @return BelongsToMany<Shed, $this, Membership, 'membership'>
     */
    public function sheds(): BelongsToMany
    {
        return $this->belongsToMany(Shed::class)
            ->using(Membership::class)
            ->as('membership')
            ->withPivot('role')
            ->withTimestamps()
            ->withCount('people')
            ->orderByPivot('created_at')
            ->orderBy('sheds.id');
    }

    public function sendPasswordResetNotification(#[SensitiveParameter] $token): void
    {
        $link = config()->string('app.url').'/reset?'.http_build_query(['token' => $token, 'email' => $this->email]);

        $text = <<<TEXT
            Somebody asked for a new password for your Hen counter account.

            Open this link to choose one. It works for one hour:
            {$link}

            If it was not you, you do not have to do anything.
            TEXT;

        Mail::raw($text, fn (Message $message) => $message->to($this->email)->subject('Choose a new password'));
    }
}
