<?php

namespace App\Enums;

enum Role: string
{
    case Owner = 'owner';
    case Editor = 'editor';
    case Viewer = 'viewer';

    /** May add and change records, and rename the shed. */
    public function canEdit(): bool
    {
        return $this !== self::Viewer;
    }
}
