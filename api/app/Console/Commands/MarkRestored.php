<?php

namespace App\Console\Commands;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * To be run once after the database was brought back from a backup, before anybody uses it again.
 *
 * It writes into every shed that this happened, and at which rev. A phone that saw more than that knows then what the
 * backup did not have, and sends it again. Running it twice does no harm.
 */
#[Signature('sheds:mark-restored')]
#[Description('Tell the phones that the database was brought back from a backup')]
class MarkRestored extends Command
{
    public function handle(): int
    {
        $marked = DB::update("UPDATE sheds SET restores = restores || jsonb_build_object('id', gen_random_uuid(), 'rev', rev)");

        $this->info("Marked sheds: {$marked}");

        return self::SUCCESS;
    }
}
