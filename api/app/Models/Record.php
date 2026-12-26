<?php

namespace App\Models;

use App\Enums\RecordKind;
use App\Sync\Snapshot;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * For reading only: records change through App\Actions\SyncShed. The id was made on a phone and is unique only
 * together with the shed.
 *
 * @property string $id
 * @property string $shed_id
 * @property RecordKind $kind
 * @property int $n
 * @property int $by_hand
 * @property string $day
 * @property int $at
 * @property bool $deleted
 * @property string|null $user_id Who changed it last.
 * @property int $rev
 * @property-read User|null $user
 */
class Record extends Model
{
    public $incrementing = false;

    public $timestamps = false;

    protected $keyType = 'string';

    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['kind' => RecordKind::class];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function snapshot(): Snapshot
    {
        return new Snapshot($this->kind, $this->n, $this->by_hand, $this->day, $this->at);
    }
}
