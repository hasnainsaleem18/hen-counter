<?php

namespace App\Actions;

use App\Enums\Refusal;
use App\Models\Record;
use App\Models\Shed;
use App\Sync\Batch;
use App\Sync\Change;
use App\Sync\Snapshot;
use Illuminate\Database\Eloquent\Collection;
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
     * @return array{applied: list<string>, refused: list<Refused>, records: Collection<int, Record>, cursor: int, more: bool, restores: list<array{id: string, rev: int}>}
     */
    public function __invoke(Shed $shed, int $cursor, array $changes): array
    {
        // A phone can only be ahead when the database was brought back from a backup. It then needs everything again.
        // It would also learn that from the restores. This still helps when nobody ran sheds:mark-restored.
        $from = $cursor > $shed->rev ? 0 : $cursor;

        [$applied, $refused, $rev] = $changes === []
            ? [[], [], $shed->rev]
            : DB::transaction(fn (): array => $this->take($shed, $changes), attempts: 3);

        $to = min($rev, $from + self::PAGE);

        // This needs no lock. A rev is saved together with its record, so everything up to $to is there. A record
        // that changes in this moment gets a later rev, and comes with a later answer.
        return [
            'applied' => $applied,
            'refused' => $refused,
            'records' => $shed->records()->where('rev', '>', $from)->where('rev', '<=', $to)->orderBy('rev')->get(),
            'cursor' => $to,
            'more' => $to < $rev,
            'restores' => $shed->restores,
        ];
    }

    /**
     * @param  list<RawChange>  $changes
     * @return array{list<string>, list<Refused>, int} the ids that are applied, the refused changes, and the new rev
     */
    private function take(Shed $shed, array $changes): array
    {
        $rev = Shed::whereKey($shed->id)->lockForUpdate()->firstOrFail()->rev;

        $latest = now()->getTimestampMs() + self::DAY_IN_MS;
        $seen = $this->seen($shed, $changes);
        $batch = new Batch($shed->id, $rev, $this->records($shed, $changes));
        $applied = [];
        $refused = [];

        foreach ($changes as $raw) {
            $id = Str::lower($raw['id']);
            $refusal = isset($seen[$id]) ? null : $batch->add(Change::read($raw, $latest));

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
        /** @var list<string> $ids */
        $ids = DB::table('changes')->where('shed_id', $shed->id)->whereIn('id', $this->uuids($changes, 'id'))->pluck('id')->all();

        return array_fill_keys($ids, true);
    }

    /**
     * What the records that these changes are about say now, the deleted ones included.
     *
     * @param  list<RawChange>  $changes
     * @return array<string, Snapshot> by record id
     */
    private function records(Shed $shed, array $changes): array
    {
        return $shed->records()->whereIn('id', $this->uuids($changes, 'record'))->get()
            ->mapWithKeys(fn (Record $record): array => [$record->id => $record->snapshot()])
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
}
