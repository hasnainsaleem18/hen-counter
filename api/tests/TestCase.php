<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Lottery;

abstract class TestCase extends BaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        // No cleaning up by chance: a test that counts queries would fail once in a while.
        Lottery::alwaysLose();
        config(['session.lottery' => [0, 100]]);
    }

    protected function tearDown(): void
    {
        Lottery::determineResultsNormally();

        parent::tearDown();
    }
}
