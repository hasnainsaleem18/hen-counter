<?php

namespace App\Actions;

use App\Enums\Refusal;
use App\Models\LogLine;
use App\Models\Record;
use App\Models\Shed;
use App\Models\User;
use App\Sync\Batch;
use App\Sync\Change;
use App\Sync\RecordState;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Takes a phone's changes into a shed and answers with everything the phone has not seen.
 *
 * Every applied change gets the next number of the shed, its rev. The shed is locked while changes are written, so two
 * phones that send at the same moment are handled one after the other, and a change that arrives twice is applied once.
 *
 * @phpstan-import-type RawChange from Change
 *
 * @phpstan-type Refused array{id: string, reason: Refusal}
 */
class SyncShed
{
    /** The most revs in one answer. */
    private const int PAGE = 500;

    /** How far ahead the clock of a phone may be. */
    private const int DAY_IN_MS = 86_400_000;

    /**
     * @param  int  $cursor  the highest rev that the phone has seen
     * @param  list<RawChange>  $changes
     * @return array{applied: list<string>, refused: list<Refused>, records: Collection<int, Record>, log: Collection<int, LogLine>, cursor: int, more: bool}
     */
    public function __invoke(Shed $shed, User $user, int $cursor, array $changes): array
    {
        // A phone can only be ahead when the database was brought back from a backup. It then needs everything again.
        $from = $cursor > $shed->rev ? 0 : $cursor;

        [$applied, $refused, $rev] = $changes === []
            ? [[], [], $shed->rev]
            : DB::transaction(fn (): array => $this->take($shed, $user, $changes), attempts: 3);

        $to = min($rev, $from + self::PAGE);

        // This needs no lock. A rev is saved together with its change, so everything up to $to is there. A record
        // that changes in this moment gets a later rev, and comes with a later answer.
        return [
            'applied' => $applied,
            'refused' => $refused,
            'records' => $this->between($shed->records(), $from, $to),
            'log' => $this->between($shed->log(), $from, $to),
            'cursor' => $to,
            'more' => $to < $rev,
        ];
    }

    /**
     * @param  list<RawChange>  $changes
     * @return array{list<string>, list<Refused>, int} the ids that are applied, the refused changes, and the new rev
     */
    private function take(Shed $shed, User $user, array $changes): array
    {
        $rev = Shed::whereKey($shed->id)->lockForUpdate()->firstOrFail()->rev;

        // Read after the lock, so that somebody who was removed a moment ago writes nothing more.
        $role = $shed->roleOf($user) ?? throw (new ModelNotFoundException)->setModel(Shed::class);

        $latest = now()->getTimestampMs() + self::DAY_IN_MS;
        $seen = $this->seen($shed, $changes);
        $batch = new Batch($shed->id, $user->id, $rev, $this->states($shed, $changes));
        $applied = [];
        $refused = [];

        foreach ($changes as $raw) {
            $id = Str::lower($raw['id']);
            $refusal = match (true) {
                isset($seen[$id]) => null,
                ! $role->canEdit() => Refusal::NotAllowed,
                default => $batch->add(Change::read($raw, $latest)),
            };

            if ($refusal === null) {
                $seen[$id] = true;
                $applied[$id] ??= $raw['id'];
            } else {
                $refused[] = ['id' => $raw['id'], 'reason' => $refusal];
            }
        }

        return [array_values($applied), $refused, $batch->save()];
    }

    /**
     * Which of these changes arrived before.
     *
     * @param  list<RawChange>  $changes
     * @return array<string, true> by change id
     */
    private function seen(Shed $shed, array $changes): array
    {
        $seen = [];
        foreach ($shed->log()->whereIn('id', $this->uuids($changes, 'id'))->get(['id']) as $line) {
            $seen[$line->id] = true;
        }

        return $seen;
    }

    /**
     * The records that these changes are about, as they are now.
     *
     * @param  list<RawChange>  $changes
     * @return array<string, RecordState> by record id
     */
    private function states(Shed $shed, array $changes): array
    {
        return $shed->records()->whereIn('id', $this->uuids($changes, 'record'))->get()
            ->mapWithKeys(fn (Record $record): array => [$record->id => new RecordState($record->snapshot(), $record->deleted)])
            ->all();
    }

    /**
     * @param  list<RawChange>  $changes
     * @param  'id'|'record'  $field
     * @return list<string>
     */
    private function uuids(array $changes, string $field): array
    {
        $ids = [];
        foreach ($changes as $change) {
            $id = $change[$field] ?? null;
            if (is_string($id) && Str::isUuid($id)) {
                $ids[] = Str::lower($id);
            }
        }

        return array_values(array_unique($ids));
    }

    /**
     * @template T of Model
     *
     * @param  HasMany<T, Shed>  $rows
     * @return Collection<int, T>
     */
    private function between(HasMany $rows, int $from, int $to): Collection
    {
        return $from === $to
            ? new Collection
            : $rows->with('user')->where('rev', '>', $from)->where('rev', '<=', $to)->orderBy('rev')->get();
    }
}
