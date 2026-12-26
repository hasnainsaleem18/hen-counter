<?php

namespace App\Enums;

/** Why a change was not applied. */
enum Refusal: string
{
    case NotAllowed = 'not_allowed';
    case Invalid = 'invalid';
    case UnknownRecord = 'unknown_record';
}
