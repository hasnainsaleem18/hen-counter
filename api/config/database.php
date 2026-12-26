<?php

use Pdo\Pgsql;

return [

    'default' => 'pgsql',

    'connections' => [

        'pgsql' => [
            'driver' => 'pgsql',
            'url' => env('DB_URL'),
            'host' => env('DB_HOST', '127.0.0.1'),
            'port' => env('DB_PORT', '5432'),
            'database' => env('DB_DATABASE', 'hen_counter'),
            'username' => env('DB_USERNAME', 'hen_counter'),
            'password' => env('DB_PASSWORD', ''),
            'charset' => 'utf8',
            'prefix' => '',
            'sslmode' => env('DB_SSLMODE', 'prefer'),
            // The log gets the query of an error, but not the names, emails and session ids in it.
            'mask_bindings_in_exception_messages' => true,
            'options' => [
                // The online database is behind PgBouncer, which gives every transaction another connection. A
                // statement that was prepared on one is missing on the next, and requests fail. This sends the values
                // next to the query, without preparing it first. For the same reason there is no search_path or
                // timezone here: Laravel would send a SET, which stays behind for whoever gets the connection next.
                Pgsql::ATTR_DISABLE_PREPARES => true,
                // Seconds to wait for the online database, which sleeps when nobody uses it.
                PDO::ATTR_TIMEOUT => 10,
            ],
        ],

    ],

];
