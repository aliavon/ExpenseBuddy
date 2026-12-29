# Run against the production compose stack. COMPOSE_PROJECT_NAME and COMPOSE_ENV_FILES select the
# project and the .env file; the stack is rebuilt from the working tree.
set -e
fail() { echo "FAIL: $1"; exit 1; }
URL=http://localhost:8000/healthz
health() { docker inspect --format '{{.State.Health.Status}}' "$1"; }
code() { curl -s -o /dev/null -w '%{http_code}' -m 6 "$URL" || true; }
wait_for() { # description, command...
  desc=$1; shift
  for i in $(seq 1 40); do "$@" && return 0; sleep 3; done
  fail "$desc"
}
is_200() { [ "$(code)" = 200 ]; }
not_200() { [ "$(code)" != 200 ]; }
server_healthy() { [ "$(health expense-buddy-server)" = healthy ]; }

export NGINX_ALLOW_PLAIN_HTTP=true
docker compose down > /dev/null 2>&1
out=$(docker compose up -d --build 2>&1)
mongo_line=$(echo "$out" | grep -n "Container expenseBuddyMongoDB *Healthy" | head -1 | cut -d: -f1)
redis_line=$(echo "$out" | grep -n "Container expenseBuddyRedis *Healthy" | head -1 | cut -d: -f1)
server_line=$(echo "$out" | grep -n "Container expense-buddy-server *Starting" | head -1 | cut -d: -f1)
[ -n "$mongo_line" ] && [ -n "$redis_line" ] && [ -n "$server_line" ] || fail "compose output lacks the expected lines"
[ "$mongo_line" -lt "$server_line" ] && [ "$redis_line" -lt "$server_line" ] || fail "the server started before mongo and redis were healthy"
echo "the server container starts only after mongo and redis report healthy"

wait_for "the server never became healthy" server_healthy
for c in expenseBuddyMongoDB expenseBuddyRedis expense-buddy-server; do
  [ "$(health $c)" = healthy ] || fail "$c is not healthy"
done
echo "mongo, redis and server report healthy"

body=$(curl -s -m 6 "$URL")
[ "$(code)" = 200 ] || fail "/healthz is not 200 with both dependencies up"
[ "$body" = '{"status":"ok"}' ] || fail "unexpected /healthz body: $body"
echo "GET /healthz -> 200 $body"

docker stop expenseBuddyRedis > /dev/null
wait_for "/healthz stayed 200 with redis stopped" not_200
echo "redis stopped -> /healthz $(code)"
docker start expenseBuddyRedis > /dev/null
wait_for "/healthz did not recover after redis returned" is_200
echo "redis back -> /healthz 200"

docker stop expenseBuddyMongoDB > /dev/null
wait_for "/healthz stayed 200 with mongo stopped" not_200
echo "mongo stopped -> /healthz $(code)"
docker start expenseBuddyMongoDB > /dev/null
wait_for "/healthz did not recover after mongo returned" is_200
echo "mongo back -> /healthz 200"

start=$(date +%s)
docker stop expense-buddy-server > /dev/null
elapsed=$(( $(date +%s) - start ))
exit_code=$(docker inspect --format '{{.State.ExitCode}}' expense-buddy-server)
[ "$exit_code" = 0 ] || fail "the server exited with $exit_code after docker stop"
[ "$elapsed" -lt 10 ] || fail "docker stop took ${elapsed}s, the server was killed"
docker logs expense-buddy-server 2>&1 | grep -q "SIGTERM received" || fail "the server did not log the SIGTERM"
echo "docker stop -> exit code 0 after ${elapsed}s"
docker start expense-buddy-server > /dev/null

out=$(docker run --rm -i --entrypoint node "$(docker compose images -q server | head -1)" - < e2e/phase8/checks/26-shutdown-fixture.js 2>&1; echo "exit=$?")
echo "$out"
echo "$out" | grep -q 'in-flight request answered 200 "finished"' || fail "the in-flight request did not finish"
echo "$out" | grep -q "exit=0" || fail "the process did not exit with 0"
echo "SIGTERM during an in-flight request: the request finished and the process exited 0"
