<?php

namespace App\Sync;

/** A record as the server has it. A deleted one still knows what it said, so that it can be brought back. */
final readonly class RecordState
{
    public function __construct(public Snapshot $says, public bool $deleted) {}
}
