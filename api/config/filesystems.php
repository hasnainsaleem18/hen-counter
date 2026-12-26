<?php

return [

    'disks' => [
        // Nothing is stored in files. Laravel's own version of this entry would serve them under /storage.
        'local' => ['driver' => 'local', 'root' => storage_path('app')],
    ],

];
