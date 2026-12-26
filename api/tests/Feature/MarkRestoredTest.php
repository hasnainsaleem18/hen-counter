<?php

use App\Models\User;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\artisan;

test('every shed says when it was brought back, and at which rev', function () {
    $sara = User::factory()->create();
    [$used, $empty] = [shedOf($sara), shedOf($sara)];
    actingAs($sara);
    sync($used, [put(), put()]);

    artisan('sheds:mark-restored')->expectsOutput('Marked sheds: 2')->assertSuccessful();
    sync($used, [put()]);
    artisan('sheds:mark-restored')->assertSuccessful();

    $restores = sync($used)->json('restores');
    expect(array_column($restores, 'rev'))->toBe([2, 3])
        ->and($restores[0]['id'])->toBeUuid()->not->toBe($restores[1]['id'])
        ->and(sync($empty)->json('restores.*.rev'))->toBe([0, 0]);
});

test('a mark changes no records', function () {
    $sara = User::factory()->create();
    $shed = shedOf($sara);
    actingAs($sara);
    $before = sync($shed, [put(), put()])->json();

    artisan('sheds:mark-restored');

    expect([...sync($shed)->json(), 'applied' => $before['applied'], 'restores' => []])->toEqual($before);
});
