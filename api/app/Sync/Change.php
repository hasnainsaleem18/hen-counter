<?php

namespace App\Sync;

use Illuminate\Support\Str;

/**
 * One change from a phone, checked.
 *
 * @phpstan-type RawChange array{id: string, record?: mixed, action?: mixed, at?: mixed, data?: mixed}
 */
final readonly class Change
{
    private function __construct(
        public string $id,
        public string $record,
        /** What the record says from now on, or null to delete it. */
        public ?Snapshot $data,
    ) {}

    /**
     * @param  RawChange  $raw
     * @param  int  $latest  the latest time a phone may give, in milliseconds
     * @return self|null null when it breaks a rule of the contract
     */
    public static function read(array $raw, int $latest): ?self
    {
        $record = $raw['record'] ?? null;
        $at = $raw['at'] ?? null;
        $data = $raw['data'] ?? null;
        $snapshot = Snapshot::read($data, $latest);

        $isRight = Str::isUuid($raw['id'])
            && is_string($record) && Str::isUuid($record)
            && is_int($at) && $at >= 0 && $at <= $latest
            && match ($raw['action'] ?? null) {
                'put' => $snapshot !== null,
                'delete' => $data === null,
                default => false,
            };

        return $isRight ? new self(Str::lower($raw['id']), Str::lower($record), $snapshot) : null;
    }
}
