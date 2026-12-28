// Phase 8 performance baseline. Seeds one large family into the scratch database server_perf_demo of a
// MongoDB replica set, starts the real server (node index.js) against it with a fake Redis, and times
// the heavy GraphQL operations over HTTP (p50/p95), then prints the MongoDB explain summary of the
// query behind each one. Nothing is optimised here; the output is the baseline.
//
// Env: MONGO_URI (required) must point at the scratch database, with credentials that can create it.
//      PERF_RUNS (default 20), PERF_SCALE (default 1; 0.1 for a quick smoke run).
//      PERF_P95_LIMIT_MS: when set, the run exits 1 if any p95 is above it or any explained query is a COLLSCAN.
const assert = require('node:assert');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { createRequire } = require('node:module');
const { startFakeRedis } = require('../fake-redis');

const root = path.resolve(__dirname, '../../..');
const serverDir = path.join(root, 'packages/server');
const serverRequire = createRequire(path.join(serverDir, 'package.json'));
const mongoose = serverRequire('mongoose');

const MONGO_URI = process.env.MONGO_URI;
assert(MONGO_URI, 'MONGO_URI must point at the scratch database server_perf_demo');
assert(/\/server_perf_demo(\?|$)/.test(MONGO_URI), 'MONGO_URI must use the database server_perf_demo, never the application database');
const RUNS = Number(process.env.PERF_RUNS || 20);
const SCALE = Number(process.env.PERF_SCALE || 1);
const API_PORT = Number(process.env.API_PORT || 18100);
const REDIS_PORT = Number(process.env.REDIS_PORT || 16380);
const EMAIL = 'perf.owner@example.com';
const PASSWORD = 'PerfPass123!';

const SIZES = {
  purchases: Math.round(50000 * SCALE),
  items: Math.round(2000 * SCALE),
  movements: Math.round(5000 * SCALE),
  income: Math.round(1000 * SCALE),
};
const YEARS = 3;
const DAY = 24 * 3600 * 1000;
const END = new Date();
const START = new Date(END.getTime() - YEARS * 365 * DAY);

// deterministic pseudo random numbers, so every run seeds the same data
let state = 12345;
const rnd = () => {
  state = (state * 1664525 + 1013904223) % 4294967296;
  return state / 4294967296;
};
const pick = list => list[Math.floor(rnd() * list.length)];
const between = (from, to) => new Date(from.getTime() + rnd() * (to.getTime() - from.getTime()));

async function insertInBatches(collection, docs, size = 5000) {
  for (let i = 0; i < docs.length; i += size) {
    await collection.insertMany(docs.slice(i, i + size), { ordered: false });
  }
}

async function seed() {
  const s = serverRequire('./src/database/schemas');
  await mongoose.connection.dropDatabase();
  // the application connects with autoIndex off; the baseline measures the indexes the schemas declare
  for (const model of Object.values(s)) {
    if (!model || typeof model.syncIndexes !== 'function') continue;
    try {
      await model.syncIndexes();
    } catch (e) {
      console.log('index sync failed for', model.modelName + ':', e.message);
    }
  }

  const currency = await s.Currency.create({ code: 'PLN', name: 'Polish Zloty', symbol: 'zl' });
  const user = await s.User.create({
    email: EMAIL,
    firstName: 'Perf',
    lastName: 'Owner',
    password: PASSWORD,
    isEmailVerified: true,
    roleInFamily: 'OWNER',
  });
  const family = await s.Family.create({ name: 'Perf Family', ownerId: user._id, currency: currency._id });
  user.familyId = family._id;
  await user.save();

  const categories = ['Dairy', 'Bakery', 'Meat', 'Vegetables', 'Drinks', 'Household', 'Sweets', 'Frozen'];
  const items = Array.from({ length: SIZES.items }, (_, i) => ({
    _id: new mongoose.Types.ObjectId(),
    familyId: family._id,
    name: `Item ${String(i).padStart(5, '0')}`,
    category: categories[i % categories.length],
  }));
  await insertInBatches(s.Item.collection, items);

  const units = ['pcs', 'kg', 'L'];
  const purchases = Array.from({ length: SIZES.purchases }, () => ({
    familyId: family._id,
    createdByUserId: user._id,
    itemId: pick(items)._id,
    quantity: 1 + Math.floor(rnd() * 5),
    unit: pick(units),
    price: Math.round(rnd() * 20000) / 100,
    discount: 0,
    date: between(START, END),
    note: '',
  }));
  await insertInBatches(s.Purchase.collection, purchases);

  const now = new Date();
  const stocks = items.map((item, i) => ({
    familyId: family._id,
    itemId: item._id,
    currentQuantity: i % 5 === 0 ? 1 : 10,
    unit: 'pcs',
    minThreshold: 3,
    createdAt: new Date(now.getTime() - i * 1000),
    updatedAt: new Date(now.getTime() - i * 1000),
  }));
  await insertInBatches(s.InventoryStock.collection, stocks);

  const movements = Array.from({ length: SIZES.movements }, () => ({
    familyId: family._id,
    itemId: pick(items)._id,
    delta: rnd() > 0.5 ? 1 : -1,
    resultingQuantity: null,
    reason: 'MANUAL_ADJUSTMENT',
    createdByUserId: user._id,
    note: '',
    createdAt: between(START, END),
  }));
  await insertInBatches(s.InventoryMovement.collection, movements);

  const type = await s.IncomeType.create({ familyId: family._id, name: 'Salary' });
  const income = Array.from({ length: SIZES.income }, () => ({
    familyId: family._id,
    date: between(START, END),
    amount: Math.round(rnd() * 500000) / 100,
    typeId: type._id,
    contributorId: user._id,
    periodicity: 'ONE_TIME',
    currencyId: currency._id,
  }));
  await insertInBatches(s.FamilyIncome.collection, income);

  return { familyId: family._id, userId: user._id, stocks: stocks.length };
}

function percentile(sorted, p) {
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, index)];
}

async function gql(token, query, variables) {
  const res = await fetch(`http://127.0.0.1:${API_PORT}/graphql`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json();
  if (body.errors) {
    const error = new Error(JSON.stringify(body.errors));
    error.code = body.errors[0]?.extensions?.code;
    throw error;
  }
  return body.data;
}

const iso = date => date.toISOString();
const monthFrom = new Date(END.getTime() - 30 * DAY);

const OPERATIONS = [
  {
    name: 'getPurchases, last 30 days',
    query: `query($from:String!,$to:String!){getPurchases(from:$from,to:$to){id quantity unit price date item{id name category}}}`,
    variables: () => ({ from: iso(monthFrom), to: iso(END) }),
    count: d => d.getPurchases.length,
  },
  {
    name: 'getPurchases, last 365 days',
    query: `query($from:String!,$to:String!){getPurchases(from:$from,to:$to){id quantity unit price date item{id name category}}}`,
    variables: () => ({ from: iso(new Date(END.getTime() - 365 * DAY)), to: iso(END) }),
    count: d => d.getPurchases.length,
  },
  {
    name: 'getPurchases, all 3 years (refused above the cap)',
    query: `query($from:String!,$to:String!){getPurchases(from:$from,to:$to){id quantity unit price date item{id name category}}}`,
    variables: () => ({ from: iso(START), to: iso(END) }),
    count: d => (d ? d.getPurchases.length : 0),
    optionalError: 'PURCHASE_RANGE_TOO_LARGE',
  },
  {
    name: 'getIncomeStatistics, all 3 years',
    query: `query($f:String!,$t:String!){getIncomeStatistics(dateFrom:$f,dateTo:$t){totalIncome averageIncome incomeCount topContributor{id} topIncomeType{id}}}`,
    variables: () => ({ f: iso(START), t: iso(END) }),
    count: d => d.getIncomeStatistics.incomeCount,
  },
  {
    name: 'getFamilyIncomeRecords, page 1 of 20, last year',
    query: `query($f:FamilyIncomeFiltersInput,$p:PaginationInput!){getFamilyIncomeRecords(filters:$f,pagination:$p,sort:{sortBy:"date",sortOrder:desc}){items{id amount date} pagination{totalCount}}}`,
    variables: () => ({ f: { dateFrom: iso(new Date(END.getTime() - 365 * DAY)), dateTo: iso(END) }, p: { page: 1, limit: 20 } }),
    count: d => d.getFamilyIncomeRecords.items.length,
  },
  {
    name: 'getInventoryStocks, page 1 of 20',
    query: `query($p:PaginationInput!){getInventoryStocks(pagination:$p){items{id currentQuantity isLowStock item{id name}} pagination{totalCount}}}`,
    variables: () => ({ p: { page: 1, limit: 20 } }),
    count: d => d.getInventoryStocks.items.length,
  },
  {
    name: 'getInventoryStocks, low stock only, page 1 of 20',
    query: `query($p:PaginationInput!){getInventoryStocks(filters:{lowStockOnly:true},pagination:$p){items{id currentQuantity isLowStock item{id name}} pagination{totalCount}}}`,
    variables: () => ({ p: { page: 1, limit: 20 } }),
    count: d => d.getInventoryStocks.items.length,
  },
  {
    name: 'getInventoryMovements, last year, page 1 of 20',
    query: `query($f:InventoryMovementsFiltersInput,$p:PaginationInput!){getInventoryMovements(filters:$f,pagination:$p){items{id delta createdAt item{id name}} pagination{totalCount}}}`,
    variables: () => ({ f: { dateFrom: iso(new Date(END.getTime() - 365 * DAY)), dateTo: iso(END) }, p: { page: 1, limit: 20 } }),
    count: d => d.getInventoryMovements.items.length,
  },
];

// an operation may be refused with a known error code once the server caps it; the time to refuse counts
async function run(token, op) {
  try {
    return await gql(token, op.query, op.variables());
  } catch (e) {
    if (op.optionalError && e.code === op.optionalError) return null;
    throw e;
  }
}

async function timeOperation(token, op) {
  const durations = [];
  let count;
  await run(token, op); // warm-up run, not counted
  for (let i = 0; i < RUNS; i += 1) {
    const started = process.hrtime.bigint();
    const data = await run(token, op);
    durations.push(Number(process.hrtime.bigint() - started) / 1e6);
    count = op.count(data);
  }
  return { durations: durations.sort((a, b) => a - b), count };
}

async function timePopulate(token) {
  const durations = [];
  let lines;
  for (let i = 0; i < RUNS; i += 1) {
    const created = await gql(token, `mutation($n:String!){createShoppingList(input:{name:$n}){id}}`, { n: `perf ${i}` });
    const id = created.createShoppingList.id;
    const started = process.hrtime.bigint();
    await gql(token, `mutation($i:ID!){populateShoppingListFromLowStock(input:{shoppingListId:$i}){id}}`, { i: id });
    durations.push(Number(process.hrtime.bigint() - started) / 1e6);
    const list = await gql(token, `query($i:ID!){getShoppingList(id:$i){id items{id}}}`, { i: id });
    lines = list.getShoppingList.items.length;
  }
  return { durations: durations.sort((a, b) => a - b), count: lines };
}

function collectStages(plan, out = { stages: [], indexes: [] }) {
  if (!plan || typeof plan !== 'object') return out;
  if (plan.stage) out.stages.push(plan.stage);
  if (plan.indexName) out.indexes.push(plan.indexName);
  if (plan.inputStage) collectStages(plan.inputStage, out);
  (plan.inputStages || []).forEach(p => collectStages(p, out));
  if (plan.shards) plan.shards.forEach(p => collectStages(p.winningPlan, out));
  return out;
}

function summarise(explain) {
  const cursor = explain.stages ? explain.stages[0].$cursor : explain;
  const plan = cursor.queryPlanner.winningPlan;
  const { stages, indexes } = collectStages(plan);
  const stats = cursor.executionStats;
  return {
    plan: stages.join(' > '),
    index: indexes[0] || '-',
    docsExamined: stats.totalDocsExamined,
    keysExamined: stats.totalKeysExamined,
    returned: stats.nReturned,
    millis: stats.executionTimeMillis,
  };
}

async function explainAll(ids) {
  const s = serverRequire('./src/database/schemas');
  const family = ids.familyId;
  const yearAgo = new Date(END.getTime() - 365 * DAY);
  const incomeMatch = { familyId: family, date: { $gte: START, $lte: END } };
  const queries = [
    ['getPurchases, last 30 days', s.Purchase.collection.find({ familyId: family, date: { $gte: monthFrom, $lte: END } })],
    ['getPurchases, last 365 days', s.Purchase.collection.find({ familyId: family, date: { $gte: yearAgo, $lte: END } })],
    ['getPurchases, all 3 years', s.Purchase.collection.find({ familyId: family, date: { $gte: START, $lte: END } })],
    ['getIncomeStatistics $match + $group', s.FamilyIncome.collection.aggregate([{ $match: incomeMatch }, { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } }])],
    ['getFamilyIncomeRecords page', s.FamilyIncome.collection.find({ familyId: family, date: { $gte: yearAgo, $lte: END } }).sort({ date: -1 }).limit(20)],
    ['getInventoryStocks page', s.InventoryStock.collection.find({ familyId: family }).sort({ updatedAt: -1 }).limit(20)],
    ['getInventoryStocks low stock', s.InventoryStock.collection.find({ familyId: family, $expr: { $lte: ['$currentQuantity', '$minThreshold'] } }).sort({ updatedAt: -1 }).limit(20)],
    ['getInventoryMovements page', s.InventoryMovement.collection.find({ familyId: family, createdAt: { $gte: yearAgo, $lte: END } }).sort({ createdAt: -1 }).limit(20)],
    ['populate: listLowStock', s.InventoryStock.collection.find({ familyId: family, $expr: { $lte: ['$currentQuantity', '$minThreshold'] } })],
  ];
  const rows = [];
  for (const [name, cursor] of queries) {
    rows.push({ name, ...summarise(await cursor.explain('executionStats')) });
  }
  return rows;
}

const fmt = n => n.toFixed(1).padStart(8);

async function main() {
  await mongoose.connect(MONGO_URI);
  console.log(`seeding server_perf_demo (scale ${SCALE})...`);
  const seedStart = Date.now();
  const ids = await seed();
  console.log(`seeded in ${((Date.now() - seedStart) / 1000).toFixed(1)} s:`, JSON.stringify(SIZES), `stock lines ${ids.stocks}`);

  const children = [];
  const redis = await startFakeRedis(REDIS_PORT);
  try {
    const api = spawn(process.execPath, ['index.js'], {
      cwd: serverDir,
      env: {
        ...process.env,
        DATABASE_HOST: MONGO_URI,
        APP_SERVER_PORT: String(API_PORT),
        REDIS_URL: `redis://127.0.0.1:${REDIS_PORT}`,
        JWT_ACCESS_SECRET: 'perf-access-secret',
        JWT_REFRESH_SECRET: 'perf-refresh-secret',
        CLIENT_URL: 'http://127.0.0.1:3000',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    children.push(api);
    api.stdout.on('data', d => process.env.VERBOSE && process.stdout.write(`[server] ${d}`));
    api.stderr.on('data', d => process.env.VERBOSE && process.stderr.write(`[server] ${d}`));
    for (let i = 0; i < 100; i += 1) {
      try {
        if ((await fetch(`http://127.0.0.1:${API_PORT}/healthz`)).ok) break;
      } catch (e) {
        /* not listening yet */
      }
      await new Promise(r => setTimeout(r, 300));
    }

    const login = await gql(null, `mutation($e:String!,$p:String!){login(input:{email:$e,password:$p}){accessToken}}`, { e: EMAIL, p: PASSWORD });
    const token = login.login.accessToken;

    console.log(`\nGraphQL timings over HTTP, ${RUNS} runs each after one warm-up (milliseconds)`);
    console.log('operation'.padEnd(52), '     p50      p95      max  rows');
    const timed = [];
    for (const op of OPERATIONS) {
      const { durations, count } = await timeOperation(token, op);
      timed.push({ name: op.name, p50: percentile(durations, 50), p95: percentile(durations, 95), max: durations[durations.length - 1], rows: count });
    }
    const populate = await timePopulate(token);
    timed.push({ name: 'populateShoppingListFromLowStock', p50: percentile(populate.durations, 50), p95: percentile(populate.durations, 95), max: populate.durations[populate.durations.length - 1], rows: populate.count });
    for (const t of timed) console.log(t.name.padEnd(52), fmt(t.p50), fmt(t.p95), fmt(t.max), String(t.rows).padStart(6));
    const slow = process.env.PERF_P95_LIMIT_MS ? timed.filter(t => t.p95 > Number(process.env.PERF_P95_LIMIT_MS)) : [];

    console.log('\nMongoDB explain (executionStats) of the query behind each operation');
    console.log('query'.padEnd(40), 'plan'.padEnd(34), 'index'.padEnd(28), 'docs'.padStart(7), 'keys'.padStart(7), 'returned'.padStart(9), 'ms'.padStart(5));
    for (const r of await explainAll(ids)) {
      console.log(r.name.padEnd(40), r.plan.padEnd(34), r.index.padEnd(28), String(r.docsExamined).padStart(7), String(r.keysExamined).padStart(7), String(r.returned).padStart(9), String(r.millis).padStart(5));
      if (process.env.PERF_P95_LIMIT_MS && r.plan.includes('COLLSCAN')) slow.push({ name: `${r.name} (COLLSCAN)` });
    }
    if (slow.length > 0) {
      console.error(`
FAIL: over the limit or unindexed: ${slow.map(t => t.name).join('; ')}`);
      process.exitCode = 1;
    } else if (process.env.PERF_P95_LIMIT_MS) {
      console.log(`
PASS: every p95 is under ${process.env.PERF_P95_LIMIT_MS} ms and no query is a COLLSCAN`);
    }
  } finally {
    children.forEach(c => c.kill());
    redis.server.close();
    await mongoose.disconnect();
  }
}

main().then(
  () => process.exit(process.exitCode || 0),
  e => {
    console.error(e);
    process.exit(1);
  }
);
