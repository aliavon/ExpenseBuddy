# Checks both nginx setups. COMPOSE_PROJECT_NAME and COMPOSE_ENV_FILES select the compose project
# and the .env file; the production stack is rebuilt from the working tree and served over plain
# HTTP (NGINX_ALLOW_PLAIN_HTTP=true) for the proxy checks, then the TLS site runs beside it.
set -e
fail() { echo "FAIL: $1"; exit 1; }
WORK=$(mktemp -d)
cleanup() { docker rm -f p8-nginx-test p8-nginx-tls > /dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT

# --- nginx -t on every config, inside the nginx image -------------------------------------------
cid=$(docker create nginx:alpine nginx -t)
docker cp nginx.conf "$cid:/etc/nginx/conf.d/default.conf"
docker start -a "$cid" 2>&1 | grep -q "test is successful" || { docker rm "$cid" > /dev/null; fail "nginx -t fails on nginx.conf"; }
docker rm "$cid" > /dev/null
echo "nginx -t: nginx.conf ok"

docker build -q -t p8nginx-client packages/client > /dev/null || fail "the client image does not build"
docker run --rm -e NGINX_ALLOW_PLAIN_HTTP=true p8nginx-client nginx -t 2>&1 | grep -q "test is successful" || fail "nginx -t fails on the plain client site"
echo "nginx -t: packages/client/nginx.conf (plain site) ok"

mkdir -p "$WORK/certs"
# a native Windows openssl needs a drive-letter path; elsewhere cygpath does not exist
CERT_DIR=$(cygpath -m "$WORK/certs" 2>/dev/null || echo "$WORK/certs")
MSYS_NO_PATHCONV=1 openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=localhost"   -keyout "$CERT_DIR/privkey.pem" -out "$CERT_DIR/fullchain.pem" > /dev/null 2>&1 || fail "openssl cannot create the test certificate"
cid=$(docker create p8nginx-client nginx -t)
docker cp "$WORK/certs" "$cid:/etc/nginx/certs"
docker start -a "$cid" 2>&1 | grep -q "test is successful" || { docker rm "$cid" > /dev/null; fail "nginx -t fails on the TLS client site"; }
docker rm "$cid" > /dev/null
echo "nginx -t: packages/client/nginx.tls.conf (TLS site) ok"

# refuses plain HTTP without a certificate and without the flag
if docker run --rm p8nginx-client nginx -t > /dev/null 2>&1; then fail "the client image starts without a certificate and without the flag"; fi
echo "no certificate and no NGINX_ALLOW_PLAIN_HTTP: the image refuses to start"

# --- the running proxy (plain HTTP) -------------------------------------------------------------
export NGINX_ALLOW_PLAIN_HTTP=true
docker compose down > /dev/null 2>&1
docker compose up -d --build > /dev/null 2>&1 || fail "the stack does not come up"
for i in $(seq 1 40); do
  [ "$(curl -s -o /dev/null -w '%{http_code}' -m 4 http://localhost/login)" = 200 ] && break
  sleep 3
done

check_headers() { # file
  for h in "content-security-policy:" "strict-transport-security:" "x-frame-options:" "x-content-type-options:" "referrer-policy:"; do
    grep -qi "^$h" "$1" || fail "response lacks $h"
  done
}

for path in /internal/telegram/link/preview /internal/telegram/me/home /internal/ /internal/telegram; do
  code=$(curl -s -D "$WORK/h" -o /dev/null -w '%{http_code}' -m 8 -X POST "http://localhost$path")
  [ "$code" = 404 ] || fail "POST $path answered $code, not 404"
  check_headers "$WORK/h"
done
echo "/internal/telegram/* answers 404, with the security headers"

for path in /api/internal/telegram/me/home //internal/telegram/me/home /graphql/../internal/telegram/me/home /%69nternal/telegram/me/home; do
  body=$(curl -s --path-as-is -m 8 -X POST "http://localhost$path")
  echo "$body" | grep -q '"ok"\|"error"\|"code"' && fail "$path reached the server: $body"
done
echo "bypass attempts (/api/, //, .., %69) do not reach the server"

curl -s -D "$WORK/h" -o "$WORK/index" -m 8 http://localhost/login > /dev/null
check_headers "$WORK/h"
grep -qi "^HTTP/.* 200" "$WORK/h" || fail "/login is not 200"
grep -q '<div id="root">' "$WORK/index" || fail "/login does not serve index.html"
grep -qi "^server: nginx$" "$WORK/h" || fail "the nginx version is exposed"
echo "/login serves index.html with the five security headers"

body=$(curl -s -m 8 -X POST http://localhost/graphql -H 'content-type: application/json' -d '{"query":"{ __typename }"}')
[ "$body" = '{"data":{"__typename":"Query"}}' ] || fail "/graphql does not reach the server: $body"
curl -s -D "$WORK/h" -o /dev/null -m 8 -X POST http://localhost/graphql -H 'content-type: application/json' -d '{"query":"{ __typename }"}'
check_headers "$WORK/h"
echo "/graphql reaches the server: $body"

[ "$(curl -s -o /dev/null -w '%{http_code}' -m 8 http://localhost/healthz)" = 404 ] || fail "/healthz is reachable from outside"
echo "/healthz is not exposed through nginx"

# --- the TLS site -------------------------------------------------------------------------------
net=$(docker inspect --format '{{range $k, $v := .NetworkSettings.Networks}}{{$k}}{{end}}' expense-buddy-server)
docker rm -f p8-nginx-tls > /dev/null 2>&1 || true
docker create --name p8-nginx-tls --network "$net" -p 8443:443 -p 8081:80 p8nginx-client > /dev/null
docker cp "$WORK/certs" p8-nginx-tls:/etc/nginx/certs
docker start p8-nginx-tls > /dev/null
for i in $(seq 1 20); do
  [ "$(curl -sk -o /dev/null -w '%{http_code}' -m 4 https://localhost:8443/login)" = 200 ] && break
  sleep 2
done
curl -sk -D "$WORK/h" -o /dev/null -m 8 https://localhost:8443/login
grep -qi "^HTTP/.* 200" "$WORK/h" || fail "https /login is not 200"
check_headers "$WORK/h"
echo "HTTPS /login -> 200 with the five security headers"
curl -s -D "$WORK/h" -o /dev/null -m 8 http://localhost:8081/login
grep -qi "^HTTP/.* 301" "$WORK/h" && grep -qi "^location: https://" "$WORK/h" || fail "HTTP does not redirect to HTTPS"
echo "HTTP redirects to HTTPS: $(grep -i '^location:' "$WORK/h" | tr -d '\r')"
body=$(curl -sk -m 8 -X POST https://localhost:8443/graphql -H 'content-type: application/json' -d '{"query":"{ __typename }"}')
[ "$body" = '{"data":{"__typename":"Query"}}' ] || fail "https /graphql does not reach the server"
[ "$(curl -sk -o /dev/null -w '%{http_code}' -m 8 -X POST https://localhost:8443/internal/telegram/me/home)" = 404 ] || fail "https /internal/ is not 404"
echo "HTTPS /graphql works and /internal/ is 404"

# --- the bundle ---------------------------------------------------------------------------------
# A test key sits in the environment of the whole build and of compose. Nothing forwards it: the
# image build gets no environment, compose lists no such variable, and no source reads it. (Create
# React App inlines every REACT_APP_* variable that reaches `yarn build`, so none may carry a secret.)
export REACT_APP_APILAYER_KEY=apilayer-test-key-7f3a91
if docker compose config 2>/dev/null | grep -qi "apilayer"; then fail "compose still forwards the APILayer key"; fi
if grep -rniE "APILAYER" packages/client/src packages/client/public packages/client/Dockerfile* > /dev/null 2>&1; then fail "the client still refers to the APILayer key"; fi
docker build -q --no-cache --target builder -t p8nginx-builder packages/client > /dev/null
docker build -q -t p8nginx-client-key packages/client > /dev/null
out=$(docker run --rm --entrypoint sh p8nginx-client-key -c 'grep -rl apilayer-test-key-7f3a91 /usr/share/nginx/html || echo none')
[ "$out" = none ] || fail "the test key is in the built bundle: $out"
echo "the built client does not contain the APILayer test key"
