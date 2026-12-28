# Run against a live production compose stack: docker compose -p fin8 --env-file .env up -d mongo redis server expense-buddy-backup
set -e
fail() { echo "FAIL: $1"; exit 1; }

out=$(docker exec expense-buddy-server node -e "
const net = require('net');
const mongoose = require('mongoose');
const redis = net.connect(6379, 'expenseBuddyRedis', () => redis.write('PING\r\n'));
redis.on('data', (d) => { console.log('redis', d.toString().trim()); redis.destroy(); });
redis.on('error', (e) => { console.log('redis ERR', e.code); process.exit(1); });
mongoose.connect('mongodb://expenseBuddyMongoDB:27017/server?replicaSet=rs0', { serverSelectionTimeoutMS: 5000 })
  .then(async () => { console.log('mongo ok=' + (await mongoose.connection.db.admin().ping()).ok); process.exit(0); })
  .catch((e) => { console.log('mongo ERR', e.message); process.exit(1); });
")
echo "$out"
echo "$out" | grep -q '^redis +PONG' || fail "server cannot ping redis by service name"
echo "$out" | grep -q '^mongo ok=1' || fail "server cannot ping mongo by service name"

out=$(docker exec expense-buddy-backup node -e "
const { MongoClient } = require('mongodb');
MongoClient.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 })
  .then(async (c) => { console.log('backup mongo ok=' + (await c.db('admin').command({ ping: 1 })).ok); await c.close(); })
  .catch((e) => { console.log('backup mongo ERR', e.message); process.exit(1); });
")
echo "$out"
echo "$out" | grep -q '^backup mongo ok=1' || fail "backup container cannot reach mongo"

for c in expenseBuddyMongoDB expenseBuddyRedis; do
  [ -z "$(docker port $c)" ] || fail "$c publishes a host port"
done
echo "mongo and redis publish no host ports"

curl -sf -m 10 -X POST localhost:8000/graphql -H 'content-type: application/json' -d '{"query":"{ __typename }"}' | grep -q '"Query"' || fail "GraphQL does not answer"
echo "GraphQL answers on the server port"

# Sustained requests so a sampling tracer sees a live connection to the stand.
for i in $(seq 1 12); do
  curl -sf -m 5 -X POST localhost:8000/graphql -H 'content-type: application/json' -d '{"query":"{ __typename }"}' > /dev/null || fail "GraphQL stopped answering"
  sleep 0.4
done
echo "GraphQL answered 12 consecutive requests"
