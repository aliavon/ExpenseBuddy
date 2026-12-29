# Run against a live production-style compose stack with MongoDB and Redis authentication on.
set -e
fail() { echo "FAIL: $1"; exit 1; }

out=$(docker exec expenseBuddyMongoDB mongo --quiet --eval "db.getSiblingDB('server').getCollectionNames()" 2>&1 || true)
echo "$out" | grep -qiE "not authorized|requires authentication|Unauthorized" || fail "unauthenticated mongo command was not refused: $out"
echo "unauthenticated mongo command refused"

out=$(docker exec expenseBuddyRedis sh -c 'unset REDISCLI_AUTH; redis-cli ping' 2>&1 || true)
echo "$out" | grep -q "NOAUTH" || fail "unauthenticated redis PING was not refused: $out"
echo "unauthenticated redis PING refused"

out=$(docker exec expenseBuddyRedis sh -c 'redis-cli -a wrong-password ping' 2>&1 || true)
echo "$out" | grep -q "WRONGPASS" || fail "redis accepted a wrong password: $out"
echo "redis rejects a wrong password"

out=$(docker exec expense-buddy-server node -e "
const mongoose = require('mongoose');
const redis = require('redis');
(async () => {
  await mongoose.connect(process.env.DATABASE_HOST, { serverSelectionTimeoutMS: 8000 });
  await mongoose.connection.db.collection('auth_check').insertOne({ at: new Date() });
  await mongoose.connection.db.collection('auth_check').drop();
  console.log('server mongo readWrite ok');
  try { await mongoose.connection.client.db('admin').collection('system.users').findOne(); console.log('server user reads admin: BAD'); }
  catch (e) { console.log('server user cannot read admin: ok'); }
  const r = redis.createClient({ url: process.env.REDIS_URL });
  await r.connect();
  await r.set('auth_check', '1', { EX: 10 });
  console.log('server redis ' + (await r.get('auth_check') === '1' ? 'ok' : 'BAD'));
  process.exit(0);
})().catch((e) => { console.log('server ERR', e.message); process.exit(1); });
" 2>&1)
echo "$out" | grep -E "^server"
echo "$out" | grep -q "server mongo readWrite ok" || fail "server cannot use mongo with its credentials"
echo "$out" | grep -q "cannot read admin: ok" || fail "server user can read the admin database"
echo "$out" | grep -q "server redis ok" || fail "server cannot use redis with its credentials"

out=$(docker exec expense-buddy-backup node -e "
const { MongoClient } = require('mongodb');
MongoClient.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 8000 })
  .then(async (c) => { const n = (await c.db('server').listCollections().toArray()).length; console.log('backup mongo ok collections=' + n); await c.close(); })
  .catch((e) => { console.log('backup ERR', e.message); process.exit(1); });
" 2>&1)
echo "$out" | grep "^backup"
echo "$out" | grep -q "^backup mongo ok" || fail "backup cannot use mongo with its credentials"

curl -sf -m 10 -X POST localhost:8000/graphql -H 'content-type: application/json' -d '{"query":"{ __typename }"}' | grep -q '"Query"' || fail "GraphQL does not answer"
echo "GraphQL answers on the server port"
