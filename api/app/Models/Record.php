<?php

namespace App\Models;

use App\Enums\RecordKind;
use App\Sync\Snapshot;
use Illuminate\Database\Eloquent\Model;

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
 * @property int $rev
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

    public function snapshot(): Snapshot
    {
        return new Snapshot($this->kind, $this->n, $this->by_hand, $this->day, $this->at);
    }
}
