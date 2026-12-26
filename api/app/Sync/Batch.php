<?php

namespace App\Sync;

use App\Enums\LogAction;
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

    /** @var list<array<string, mixed>> */
    private array $log = [];

    /**
     * @param  int  $rev  the last number the shed gave to a change
     * @param  array<string, RecordState>  $states  by record id, at least those that the changes are about
     */
    public function __construct(
        private readonly string $shedId,
        private readonly string $userId,
        private int $rev,
        private array $states,
    ) {}

    /** @param Change|null $change null when it breaks a rule of the contract */
    public function add(?Change $change): ?Refusal
    {
        if ($change === null) {
            return Refusal::Invalid;
        }

        $state = $this->states[$change->record] ?? null;

        if ($change->data === null) {
            if ($state === null) {
                return Refusal::UnknownRecord;
            }

            $this->apply($change, LogAction::Delete, before: $state->says, after: null, state: new RecordState($state->says, true));

            return null;
        }

        if ($state !== null && $state->says->kind !== $change->data->kind) {
            return Refusal::Invalid;
        }

        $before = $state === null || $state->deleted ? null : $state->says;
        $action = $before === null ? LogAction::Add : LogAction::Edit;
        $this->apply($change, $action, $before, after: $change->data, state: new RecordState($change->data, false));

        return null;
    }

    /** @return int the last number the shed gave to a change, now */
    public function save(): int
    {
        if ($this->log !== []) {
            DB::table('records')->upsert(array_values($this->records), ['shed_id', 'id']);
            DB::table('changes')->insert($this->log);
            DB::table('sheds')->where('id', $this->shedId)->update(['rev' => $this->rev]);
        }

        return $this->rev;
    }

    private function apply(Change $change, LogAction $action, ?Snapshot $before, ?Snapshot $after, RecordState $state): void
    {
        $this->rev++;
        $this->states[$change->record] = $state;
        $this->records[$change->record] = [
            'shed_id' => $this->shedId,
            'id' => $change->record,
            ...$state->says->toArray(),
            'deleted' => $state->deleted,
            'user_id' => $this->userId,
            'rev' => $this->rev,
        ];
        $this->log[] = [
            'shed_id' => $this->shedId,
            'id' => $change->id,
            'record_id' => $change->record,
            'action' => $action->value,
            'before' => $before === null ? null : json_encode($before->toArray(), JSON_THROW_ON_ERROR),
            'after' => $after === null ? null : json_encode($after->toArray(), JSON_THROW_ON_ERROR),
            'undoes' => $change->undoes,
            'user_id' => $this->userId,
            'at' => $change->at,
            'rev' => $this->rev,
        ];
    }
}
