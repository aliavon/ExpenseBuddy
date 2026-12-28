# Renders both compose stacks and runs `nginx -t` on every nginx configuration inside the nginx
# image. Needs Docker, openssl and the compose variables the files require (see ci.yml).
set -e
fail() { echo "FAIL: $1"; exit 1; }

docker compose -f docker-compose.yml config > /dev/null || fail "the production stack does not render"
docker compose -f docker-compose.yml -f docker-compose.dev.yml config > /dev/null || fail "the dev stack does not render"
echo "docker compose config: production and dev stacks render"

WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
CERT_DIR=$(cygpath -m "$WORK/certs" 2>/dev/null || echo "$WORK/certs")
mkdir -p "$WORK/certs"
MSYS_NO_PATHCONV=1 openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=localhost" \
  -keyout "$CERT_DIR/privkey.pem" -out "$CERT_DIR/fullchain.pem" > /dev/null 2>&1 || fail "openssl cannot create the test certificate"

nginx_test() { # name, site config, [with certificates]
  cid=$(docker create nginx:alpine nginx -t)
  docker cp packages/client/nginx/. "$cid:/etc/nginx/snippets/"
  docker cp "$2" "$cid:/etc/nginx/conf.d/default.conf"
  [ -z "$3" ] || docker cp "$WORK/certs" "$cid:/etc/nginx/certs"
  if docker start -a "$cid" 2>&1 | grep -q "test is successful"; then
    docker rm "$cid" > /dev/null
    echo "nginx -t: $1 ok"
  else
    docker rm "$cid" > /dev/null
    fail "nginx -t fails on $1"
  fi
}

nginx_test "nginx.conf (dev proxy)" nginx.conf
nginx_test "packages/client/nginx.conf (plain site)" packages/client/nginx.conf
nginx_test "packages/client/nginx.tls.conf (TLS site)" packages/client/nginx.tls.conf certs
