<?php

return [

    'driver' => env('SESSION_DRIVER', 'database'),

    // Minutes. Every visit starts the 60 days again.
    'lifetime' => 60 * 24 * 60,

    'cookie' => 'hen_counter_session',

    'secure' => env('APP_ENV', 'production') === 'production',

    'http_only' => true,

    'same_site' => 'lax',

];
