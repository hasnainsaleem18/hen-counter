<?php

namespace App\Models;

use App\Enums\LogAction;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * An applied change: who changed what. For reading only: lines are written by App\Actions\SyncShed and never change.
 *
 * @property string $id
 * @property string $shed_id
 * @property string $record_id
 * @property LogAction $action
 * @property array<string, mixed>|null $before
 * @property array<string, mixed>|null $after
 * @property string|null $undoes
 * @property string|null $user_id
 * @property int $at
 * @property int $rev
 * @property-read User|null $user
 */
class LogLine extends Model
{
    public $incrementing = false;

    public $timestamps = false;

    protected $table = 'changes';

    protected $keyType = 'string';

    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['action' => LogAction::class, 'before' => 'array', 'after' => 'array'];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
