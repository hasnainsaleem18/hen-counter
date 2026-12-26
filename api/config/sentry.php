<?php

use App\Support\ProblemReport;

return [

    // Where reports about problems go. Not a secret. Without it nothing is sent.
    'dsn' => env('SENTRY_LARAVEL_DSN'),

    // Vercel says which site this is and which commit it was made from.
    'environment' => env('VERCEL_ENV') === 'production' ? 'production' : 'test',
    'release' => env('VERCEL_GIT_COMMIT_SHA'),

    'before_send' => [ProblemReport::class, 'onlyTheProblem'],

    // Only problems. No trail of what happened before, no timings, no logs, no numbers.
    'max_breadcrumbs' => 0,
    'traces_sample_rate' => null,
    'enable_logs' => false,
    'enable_metrics' => false,
    'max_request_body_size' => 'never',

    // The person waits for the answer meanwhile.
    'http_connect_timeout' => 2,
    'http_timeout' => 3,

];
