<?php

namespace App\Http\Requests;

use App\Sync\Change;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Checks only what the whole request needs. What a single change says is checked in App\Sync\Change, because one bad
 * change must not stop the others.
 *
 * @phpstan-import-type RawChange from Change
 */
class SyncRequest extends FormRequest
{
    private const int MOST_CHANGES = 200;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'cursor' => ['required', 'integer:strict', 'min:0'],
            'changes' => ['present', 'list', 'max:'.self::MOST_CHANGES],
            'changes.*' => ['array'],
            'changes.*.id' => ['required', 'string'],
        ];
    }

    public function cursor(): int
    {
        return $this->integer('cursor');
    }

    /** @return list<RawChange> */
    public function changes(): array
    {
        /** @var list<RawChange> */
        return $this->array('changes');
    }
}
