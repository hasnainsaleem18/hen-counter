<?php

namespace App\Sync;

use App\Enums\Refusal;
use Illuminate\Support\Facades\DB;

/**
 * The changes of one request. They are worked out in memory, each on top of the one before, and saved in one go, so a
 * full batch costs the database as little as a single change. The shed has to be locked from before the records are
 * read until after save().
 */
final class Batch
{
    /** @var array<string, array<string, mixed>> what each changed record is in the end, by its id */
    private array $records = [];

    /** @var list<array{shed_id: string, id: string, rev: int}> */
    private array $changes = [];

    /**
     * @param  int  $rev  the last number the shed gave to a change
     * @param  array<string, Snapshot>  $says  what records say, by record id, at least those that the changes are about
     */
    public function __construct(
        private readonly string $shedId,
        private int $rev,
        private array $says,
    ) {}

    /** @param Change|null $change null when it breaks a rule of the contract */
    public function add(?Change $change): ?Refusal
    {
        if ($change === null) {
            return Refusal::Invalid;
        }

        $before = $this->says[$change->record] ?? null;
        // A deleted record still knows what it said, because its kind may not change when it is brought back.
        $says = $change->data ?? $before;

        if ($says === null) {
            return Refusal::UnknownRecord;
        }

        if ($before !== null && $before->kind !== $says->kind) {
            return Refusal::Invalid;
        }

        $this->rev++;
        $this->says[$change->record] = $says;
        $this->records[$change->record] = [
            'shed_id' => $this->shedId,
            'id' => $change->record,
            ...$says->toArray(),
            'deleted' => $change->data === null,
            'rev' => $this->rev,
        ];
        $this->changes[] = ['shed_id' => $this->shedId, 'id' => $change->id, 'rev' => $this->rev];

        return null;
    }

    /** @return int the last number the shed gave to a change, now */
    public function save(): int
    {
        if ($this->changes !== []) {
            DB::table('records')->upsert(array_values($this->records), ['shed_id', 'id']);
            DB::table('changes')->insert($this->changes);
            DB::table('sheds')->where('id', $this->shedId)->update(['rev' => $this->rev]);
        }

        return $this->rev;
    }
}
