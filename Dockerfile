FROM rust:1.85-slim-bookworm AS rate_limiter_builder
WORKDIR /build/rate-limiter
COPY rate-limiter/Cargo.toml ./
COPY rate-limiter/src ./src
RUN cargo build --release

FROM node:22-slim AS ts_builder
WORKDIR /build
COPY package.json package-lock.json tsconfig.json ./
RUN npm ci
COPY src ./src
RUN npm run build

FROM php:8.3-fpm-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends \
      nginx \
      ffmpeg \
      python3 \
      python3-pip \
      ca-certificates \
    && php -r 'foreach (["curl","json","mbstring"] as $e) { if (!extension_loaded($e)) { fwrite(STDERR, "missing ext: $e\n"); exit(1); } }' \
    && pip3 install --no-cache-dir --break-system-packages yt-dlp \
    && rm -rf /var/lib/apt/lists/* \
    && rm -f /etc/nginx/sites-enabled/default

WORKDIR /var/www/mozaical
COPY --from=rate_limiter_builder /build/rate-limiter/target/release/mozaical-rate-limiter /usr/local/bin/mozaical-rate-limiter
COPY index.html style.css style-light.css favicon.svg logo.svg convert.php ./
COPY --from=ts_builder /build/js ./js
COPY php ./php
COPY db ./db
COPY scripts ./scripts
COPY deploy/nginx.conf /etc/nginx/conf.d/mozaical.conf

RUN chmod +x /var/www/mozaical/scripts/*.sh /var/www/mozaical/scripts/*.py \
    && mkdir -p /var/www/mozaical/temp_downloads /var/www/mozaical/data \
    && chown -R www-data:www-data /var/www/mozaical/temp_downloads /var/www/mozaical/data \
    && { \
      echo 'display_errors = Off'; \
      echo 'log_errors = On'; \
      echo 'expose_php = Off'; \
      echo 'upload_max_filesize = 200M'; \
      echo 'post_max_size = 210M'; \
      echo 'max_execution_time = 300'; \
      echo 'memory_limit = 256M'; \
    } > /usr/local/etc/php/conf.d/mozaical.ini

ENV LISTEN_ADDR=127.0.0.1:8081 \
    UPSTREAM_ADDR=127.0.0.1:8082 \
    TRUST_PROXY_HEADERS=true \
    MAX_SEARCH_PER_MIN=30 \
    MAX_CONVERT_PER_MIN=6 \
    MAX_CONCURRENT_CONVERTS=2 \
    MOZAICAL_STATS_DB=/var/www/mozaical/data/stats.db \
    CLEANUP_MAX_AGE_MIN=30

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -fsS http://127.0.0.1/convert.php?action=stats >/dev/null || exit 1

ENTRYPOINT ["/var/www/mozaical/scripts/entrypoint.sh"]
