<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Mail\Message;
use Illuminate\Support\Facades\Mail;
use SensitiveParameter;

/**
 * @property string $id
 * @property string $name
 * @property string $email
 * @property string $password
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

    /** @return HasMany<Shed, $this> the oldest first */
    public function sheds(): HasMany
    {
        return $this->hasMany(Shed::class)->orderBy('created_at')->orderBy('id');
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
