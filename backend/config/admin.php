<?php

// The first person who can sign in (database/seeders/DatabaseSeeder.php), from .env.
return [
    'name' => env('OKJT_ADMIN_NAME', 'Mkreativity admin'),
    'email' => env('OKJT_ADMIN_EMAIL'),
    'password' => env('OKJT_ADMIN_PASSWORD'),
];
