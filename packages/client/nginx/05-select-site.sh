#!/bin/sh
# Runs before nginx starts (the image runs every script in /docker-entrypoint.d).
set -e

CERT=/etc/nginx/certs/fullchain.pem
KEY=/etc/nginx/certs/privkey.pem

if [ "$NGINX_ALLOW_PLAIN_HTTP" = "true" ]; then
  echo "05-select-site: NGINX_ALLOW_PLAIN_HTTP=true, serving plain HTTP (local use only)"
  cp /etc/nginx/site-http.conf /etc/nginx/conf.d/default.conf
elif [ -f "$CERT" ] && [ -f "$KEY" ]; then
  echo "05-select-site: certificate found, serving HTTPS and redirecting HTTP to it"
  cp /etc/nginx/site-tls.conf /etc/nginx/conf.d/default.conf
else
  echo "05-select-site: no certificate in /etc/nginx/certs (fullchain.pem and privkey.pem) and NGINX_ALLOW_PLAIN_HTTP is not true; refusing to serve plain HTTP" >&2
  exit 1
fi
