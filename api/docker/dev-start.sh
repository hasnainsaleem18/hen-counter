#!/bin/sh
# Gets a fresh clone ready, then runs the command it was given.
set -e

composer install --no-interaction --no-progress

if [ ! -f .env ]; then
    cp .env.example .env
    php artisan key:generate
fi

php artisan migrate --force

exec "$@"
