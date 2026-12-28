# Checks the base file plus the dev override. COMPOSE_ENV_FILES names the .env file. Starts the
# dev stack with start.sh --dev, replays the phase 5 and 6 browser flows, stops the stack and
# replays the phase 7 flow, which starts its own compose project.
set -e
fail() { echo "FAIL: $1"; exit 1; }
PROD="-f docker-compose.yml"
DEV="-f docker-compose.yml -f docker-compose.dev.yml"
envval() { grep -E "^$1=" "$COMPOSE_ENV_FILES" | head -1 | cut -d= -f2-; }

docker compose $PROD config > /dev/null 2>&1 || fail "the production stack does not render"
docker compose $DEV config > /dev/null 2>&1 || fail "the dev stack (base plus override) does not render"
echo "docker compose config renders the production and the dev stack"

python - <<'PY' || fail "an environment variable is defined in both files"
import re, sys
def env_vars(path):
    found, service, in_env = set(), None, False
    for line in open(path, encoding="utf-8"):
        line = line.rstrip("\n")
        m = re.match(r"^  ([A-Za-z0-9_-]+):\s*$", line)
        if m: service, in_env = m.group(1), False
        elif re.match(r"^    environment:\s*$", line): in_env = True
        elif re.match(r"^    \S", line): in_env = False
        elif in_env:
            m = re.match(r"^      - ([A-Za-z0-9_]+)=", line)
            if m: found.add((service, m.group(1)))
    return found
both = env_vars("docker-compose.yml") & env_vars("docker-compose.dev.yml")
if both:
    print("defined in both:", sorted(both)); sys.exit(1)
print("no environment variable is defined in both files")
PY

rendered=$(docker compose $PROD config 2>/dev/null)
if echo "$rendered" | grep -E "^\s+links:" > /dev/null; then fail "the production config has a links entry"; fi
if echo "$rendered" | grep -E "/home/app/src|/home/app/build" > /dev/null; then fail "the production config bind-mounts source code"; fi
echo "the production config has no links and no bind mount of source code"

docker compose $DEV down -v --remove-orphans > /dev/null 2>&1 || true
bash start.sh --dev > /dev/null 2>&1 || fail "start.sh --dev does not bring the stack up"
for i in $(seq 1 40); do
  [ "$(curl -s -o /dev/null -w '%{http_code}' -m 4 http://localhost:8080/login)" = 200 ] && break
  sleep 3
done
# the dev server answers pages before webpack has compiled the bundle
for i in $(seq 1 60); do
  docker logs expense-buddy-client 2>&1 | grep -q "webpack compiled" && break
  sleep 3
done
for c in expenseBuddyMongoDB expenseBuddyRedis expense-buddy-server; do
  [ "$(docker inspect --format '{{.State.Health.Status}}' $c)" = healthy ] || fail "$c is not healthy after start.sh --dev"
done
echo "start.sh --dev brings the merged dev stack up healthy"

export MSYS_NO_PATHCONV=1
export MONGO_APP_USER=$(envval MONGO_APP_USER) MONGO_APP_PASSWORD=$(envval MONGO_APP_PASSWORD) MONGO_CONTAINER=expenseBuddyMongoDB
clear_db() {
  docker exec expenseBuddyMongoDB mongo server --quiet -u "$MONGO_APP_USER" -p "$MONGO_APP_PASSWORD" --authenticationDatabase server \
    --eval "db.getCollectionNames().forEach(function (c) { db[c].deleteMany({}); })" > /dev/null
}

clear_db
docker cp e2e/phase5/seed-demo.js expense-buddy-server:/home/app/seed-demo.js
docker exec expense-buddy-server node /home/app/seed-demo.js > /dev/null 2>&1 || fail "the phase 5 seed fails"
docker exec expense-buddy-server node -e "
const m = require('/home/app/node_modules/mongoose');
const { Item, InventoryStock } = require('/home/app/src/database/schemas');
(async () => {
  await m.connect(process.env.DATABASE_HOST);
  const item = await Item.findOne({ name: 'Milk' }).setOptions({ skipTenantScope: true });
  await InventoryStock.create({ familyId: item.familyId, itemId: item._id, currentQuantity: 2, unit: 'L', minThreshold: 5 });
  process.exit(0);
})().catch((e) => { console.log(e.message); process.exit(1); });" > /dev/null 2>&1 || fail "the Milk stock cannot be seeded"
sh e2e/phase5/verify-flow.sh || fail "the phase 5 flow fails on the merged dev stack"
echo "phase 5 flow passes on the merged dev stack"

clear_db
docker cp e2e/phase6/seed-demo.js expense-buddy-server:/home/app/seed-demo.js
docker exec expense-buddy-server node /home/app/seed-demo.js > /dev/null 2>&1 || fail "the phase 6 seed fails"
sh e2e/phase6/verify-flow.sh || fail "the phase 6 flow fails on the merged dev stack"
echo "phase 6 flow passes on the merged dev stack"

docker compose $DEV down -v --remove-orphans > /dev/null 2>&1
sh e2e/phase7/verify-flow.sh | tail -1 | grep -q "Phase 7 flow passed" || fail "the phase 7 flow fails"
echo "phase 7 flow passes on the merged dev stack"
