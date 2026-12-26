# syntax=docker/dockerfile:1

FROM dunglas/frankenphp:1-php8.4-bookworm AS base
WORKDIR /app
# The program comes with a permission to use low ports. Where a platform takes that away, it would not even start.
RUN install-php-extensions pdo_pgsql \
    && cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
    && setcap -r /usr/local/bin/frankenphp
COPY docker/php.ini "$PHP_INI_DIR/conf.d/zz-app.ini"
COPY docker/Caddyfile /etc/frankenphp/Caddyfile
CMD ["frankenphp", "run", "--config", "/etc/frankenphp/Caddyfile", "--adapter", "caddyfile"]


FROM base AS with-composer
RUN apt-get update && apt-get install -y --no-install-recommends unzip && rm -rf /var/lib/apt/lists/*
COPY --from=composer:2 /usr/bin/composer /usr/local/bin/composer
ENV COMPOSER_ALLOW_SUPERUSER=1
COPY composer.json composer.lock ./


# For work on a laptop, used by compose.yaml. The code itself is mounted, not copied.
FROM with-composer AS dev
COPY docker/php-dev.ini "$PHP_INI_DIR/conf.d/zzz-dev.ini"
RUN composer install --no-interaction --no-progress --no-scripts --no-autoloader
ENTRYPOINT ["/app/docker/dev-start.sh"]
CMD ["frankenphp", "run", "--config", "/app/docker/Caddyfile", "--adapter", "caddyfile"]


FROM with-composer AS build
RUN composer install --no-interaction --no-progress --no-dev --no-scripts --no-autoloader
COPY . .
RUN composer dump-autoload --no-dev --optimize \
    && php artisan route:cache


FROM base AS production
COPY --from=build /app /app
RUN chown -R www-data:www-data /config /data
USER www-data
EXPOSE 80
# Not /api/health: that one asks the database, and every 30 seconds would never let an online database sleep.
HEALTHCHECK CMD curl --fail --silent "http://127.0.0.1:${PORT:-80}/api/config" || exit 1
