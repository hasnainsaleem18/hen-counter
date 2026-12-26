<?php

namespace App\Enums;

enum LogAction: string
{
    case Add = 'add';
    case Edit = 'edit';
    case Delete = 'delete';
}
