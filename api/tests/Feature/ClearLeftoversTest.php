<?php

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Lottery;

use function Pest\Laravel\get;

test('finished limits and old sessions of visitors are cleared, everything else stays', function () {
    $user = User::factory()->create();
    $session = fn (string $id, ?string $userId, int $hours) => DB::table('sessions')->insert([
        'id' => $id, 'user_id' => $userId, 'payload' => '', 'last_activity' => now()->subHours($hours)->getTimestamp(),
    ]);
    $session('visitor-old', null, 25);
    $session('visitor-new', null, 23);
    $session('person-old', $user->id, 24 * 50);
    DB::table('cache')->insert([
        ['key' => 'finished', 'value' => '', 'expiration' => now()->subSecond()->getTimestamp()],
        ['key' => 'running', 'value' => '', 'expiration' => now()->addMinute()->getTimestamp()],
    ]);

    Lottery::alwaysWin();
    get('/api/sanctum/csrf-cookie')->assertNoContent();

    expect(DB::table('sessions')->whereLike('id', '%-%')->pluck('id')->all())->toEqualCanonicalizing(['visitor-new', 'person-old'])
        ->and(DB::table('cache')->pluck('key')->all())->toBe(['running']);
});
