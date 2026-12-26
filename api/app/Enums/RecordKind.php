<?php

namespace App\Enums;

enum RecordKind: string
{
    case Count = 'count';
    case Eggs = 'eggs';

    private const int MOST = 100_000;

    public function allows(int $n): bool
    {
        $least = match ($this) {
            self::Count => 0,
            self::Eggs => -self::MOST,
        };

        return $n >= $least && $n <= self::MOST;
    }

    /** Only hens in a count can be added by hand, and never more than the count itself. */
    public function allowsByHand(int $byHand, int $n): bool
    {
        return $byHand >= 0 && $byHand <= ($this === self::Count ? $n : 0);
    }
}
