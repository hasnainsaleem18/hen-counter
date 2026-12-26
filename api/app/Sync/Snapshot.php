<?php

namespace App\Sync;

use App\Enums\RecordKind;

/** What a record says. Whether it is deleted, and when it arrived, is not part of that. */
final readonly class Snapshot
{
    public function __construct(
        public RecordKind $kind,
        public int $n,
        public int $byHand,
        public string $day,
        public int $at,
    ) {}

    /**
     * @param  int  $latest  the latest time a phone may give, in milliseconds
     * @return self|null null when it breaks a rule of the contract
     */
    public static function read(mixed $raw, int $latest): ?self
    {
        if (! is_array($raw)) {
            return null;
        }

        $kind = $raw['kind'] ?? null;
        $kind = is_string($kind) ? RecordKind::tryFrom($kind) : null;
        $n = $raw['n'] ?? null;
        $byHand = $raw['by_hand'] ?? null;
        $day = $raw['day'] ?? null;
        $at = $raw['at'] ?? null;

        return $kind !== null
            && is_int($n) && $kind->allows($n)
            && is_int($byHand) && $kind->allowsByHand($byHand, $n)
            && is_string($day) && self::isDay($day)
            && is_int($at) && $at >= 0 && $at <= $latest
                ? new self($kind, $n, $byHand, $day, $at)
                : null;
    }

    /** @return array{kind: string, n: int, by_hand: int, day: string, at: int} */
    public function toArray(): array
    {
        return ['kind' => $this->kind->value, 'n' => $this->n, 'by_hand' => $this->byHand, 'day' => $this->day, 'at' => $this->at];
    }

    private static function isDay(string $day): bool
    {
        return preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $day, $part) === 1
            && checkdate((int) $part[2], (int) $part[3], (int) $part[1]);
    }
}
