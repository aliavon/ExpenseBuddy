// Phase 8 browser check for the session storage: refresh token in an httpOnly cookie, access token in
// memory only. Starts everything on this machine, no Docker: an in-memory MongoDB replica set, a fake
// Redis, the real server (node index.js), the built client served by a small static server that proxies
// /graphql like nginx does, then drives headless Chromium.
//
// Prerequisites: `yarn build` in packages/client and `yarn install` in packages/server and packages/client.
// Chromium and playwright-core are found the same way as in e2e/phase6/run-flow.js.
// Env: TMP/TEMP may point at a roomy drive (mongodb-memory-server writes its data there).
const assert = require('node:assert');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { createRequire } = require('node:module');
const { startFakeRedis } = require('./fake-redis');

const root = path.resolve(__dirname, '../..');
const serverDir = path.join(root, 'packages/server');
const buildDir = path.join(root, 'packages/client/build');
const serverRequire = createRequire(path.join(serverDir, 'package.json'));

// Reuse the mongod binary the server's Jest setup already downloaded instead of fetching another
process.env.MONGOMS_DOWNLOAD_DIR = process.env.MONGOMS_DOWNLOAD_DIR || path.join(serverDir, 'node_modules/.cache/mongodb-memory-server');
process.env.MONGOMS_VERSION = process.env.MONGOMS_VERSION || '6.0.14';

const WEB_PORT = Number(process.env.WEB_PORT || 13000);
const API_PORT = Number(process.env.API_PORT || 18000);
const REDIS_PORT = Number(process.env.REDIS_PORT || 16379);
const EMAIL = 'session.demo@example.com';
const PASSWORD = 'DemoPass123!';
const JWT = /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\./;

function loadPlaywright() {
  try {
    return require('playwright-core');
  } catch (e) {
    const globalCore = path.join(
      process.env.APPDATA || '',
      'npm/node_modules/@playwright/cli/node_modules/playwright-core'
    );
    return require(process.env.PLAYWRIGHT_CORE || globalCore);
  }
}

function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const dir = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  if (!fs.existsSync(dir)) return undefined;
  return fs
    .readdirSync(dir)
    .filter(d => /^chromium-\d+$/.test(d))
    .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]))
    .map(d => path.join(dir, d, 'chrome-win64', 'chrome.exe'))
    .find(fs.existsSync);
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon', '.svg': 'image/svg+xml' };

// Serves the build, falls back to index.html for client routes, forwards /graphql to the API.
function startWeb() {
  const web = http.createServer((req, res) => {
    if (req.url.startsWith('/graphql')) {
      const upstream = http.request(
        { host: '127.0.0.1', port: API_PORT, path: req.url, method: req.method, headers: req.headers },
        reply => {
          res.writeHead(reply.statusCode, reply.headers);
          reply.pipe(res);
        }
      );
      upstream.on('error', () => res.writeHead(502).end());
      req.pipe(upstream);
      return;
    }
    const requested = path.join(buildDir, decodeURIComponent(req.url.split('?')[0]));
    const file = requested.startsWith(buildDir) && fs.existsSync(requested) && fs.statSync(requested).isFile()
      ? requested
      : path.join(buildDir, 'index.html');
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(resolve => web.listen(WEB_PORT, '127.0.0.1', () => resolve(web)));
}

async function waitForApi() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const reply = await fetch(`http://127.0.0.1:${API_PORT}/graphql`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: '{ __typename }' }),
      });
      if (reply.ok) return;
    } catch (e) {
      // not listening yet
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw new Error('The server did not start');
}

async function seed(uri) {
  const mongoose = serverRequire('mongoose');
  const { Currency, User, Family } = serverRequire('./src/database/schemas');
  await mongoose.connect(uri);
  const currency = await Currency.create({ code: 'PLN', name: 'Polish Zloty', symbol: 'zl' });
  const user = await User.create({
    firstName: 'Session',
    lastName: 'Demo',
    email: EMAIL,
    password: PASSWORD,
    isEmailVerified: true,
    roleInFamily: 'OWNER',
  });
  const family = await Family.create({ name: 'Session Family', ownerId: user._id, currency: currency._id });
  user.familyId = family._id;
  await user.save();
  await mongoose.disconnect();
}

const gql = (query, variables) => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ query, variables }),
});

function step(message) {
  console.log(`\n== ${message}`);
}
function ok(message) {
  console.log(`   ok: ${message}`);
}

async function flow(browser) {
  const base = `http://127.0.0.1:${WEB_PORT}`;
  const context = await browser.newContext();
  const page = await context.newPage();
  const shotDir = path.resolve(process.env.SHOT_DIR || path.join(__dirname, 'screenshots'));
  fs.mkdirSync(shotDir, { recursive: true });
  const shot = name => page.screenshot({ path: path.join(shotDir, `${name}.png`) });
  const refreshCookie = async () => (await context.cookies(`${base}/graphql`)).find(c => c.name === 'refresh_token');

  step('sign in through the login page');
  await page.goto(`${base}/login`);
  await page.getByPlaceholder('Enter your email').fill(EMAIL);
  await page.getByPlaceholder('Enter password').fill(PASSWORD);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL(url => !url.pathname.startsWith('/login'), { timeout: 15000 });
  await page.waitForLoadState('networkidle');
  await shot('1-signed-in');
  ok(`landed on ${new URL(page.url()).pathname}`);

  step('no token is readable from the page');
  const storage = await page.evaluate(() => ({
    local: Object.entries(localStorage),
    session: Object.entries(sessionStorage),
    cookie: document.cookie,
  }));
  for (const [key, value] of [...storage.local, ...storage.session]) {
    assert(!JWT.test(value), `storage key "${key}" holds a token`);
    assert(!/token/i.test(key), `storage key "${key}" looks like a token`);
  }
  ok(`localStorage keys: ${storage.local.map(([k]) => k).join(', ') || '(none)'}; sessionStorage keys: ${storage.session.map(([k]) => k).join(', ') || '(none)'}`);
  assert(!/refresh_token/.test(storage.cookie), 'document.cookie shows the refresh cookie');
  assert(!JWT.test(storage.cookie), 'document.cookie holds a token');
  ok(`document.cookie is "${storage.cookie}"`);

  step('the refresh cookie is httpOnly');
  const cookie = await refreshCookie();
  assert(cookie, 'the browser holds no refresh_token cookie');
  assert.strictEqual(cookie.httpOnly, true, 'cookie is not httpOnly');
  assert.strictEqual(cookie.sameSite, 'Strict');
  assert.strictEqual(cookie.path, '/graphql');
  assert(cookie.expires > Date.now() / 1000, 'cookie has no future expiry');
  ok(`httpOnly=${cookie.httpOnly} sameSite=${cookie.sameSite} path=${cookie.path}`);
  const oldRefreshToken = cookie.value;

  step('a reload keeps the user signed in');
  await page.reload();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1000);
  assert(!new URL(page.url()).pathname.startsWith('/login'), `reload sent the user to ${page.url()}`);
  const after = await page.evaluate(() => ({ local: Object.entries(localStorage), cookie: document.cookie }));
  for (const [key, value] of after.local) assert(!JWT.test(value), `storage key "${key}" holds a token after reload`);
  const rotated = await refreshCookie();
  assert(rotated && rotated.value !== oldRefreshToken, 'the refresh token was not rotated on reload');
  await shot('2-after-reload');
  ok(`still on ${new URL(page.url()).pathname}, refresh token rotated, storage still holds no token`);
  const rotatedValue = rotated.value;

  step('logging out clears the cookie');
  await page.getByText('Session Demo').first().click();
  await page.getByRole('button', { name: 'Logout', exact: true }).first().click();
  await page.getByRole('button', { name: 'Logout', exact: true }).last().click();
  await page.waitForURL(url => url.pathname.startsWith('/login'), { timeout: 15000 });
  assert.strictEqual(await refreshCookie(), undefined, 'the refresh cookie survived logout');
  ok('cookie removed, back on /login');
  await shot('3-logged-out');

  step('the old refresh tokens are refused');
  for (const [label, token] of [['the one from before the reload', oldRefreshToken], ['the one the browser held at logout', rotatedValue]]) {
    const reply = await fetch(`${base}/graphql`, gql('mutation($t: String) { refreshToken(token: $t) { accessToken } }', { t: token }));
    const body = await reply.json();
    assert(!body.data?.refreshToken, `${label} was accepted`);
    ok(`${label}: ${body.errors?.[0]?.extensions?.code || body.errors?.[0]?.message}`);
  }

  step('a reload after logout stays on the login page');
  await page.reload();
  await page.waitForLoadState('networkidle');
  assert(new URL(page.url()).pathname.startsWith('/login'), `expected /login, got ${page.url()}`);
  ok('signed out');
}

(async () => {
  const children = [];
  const closers = [];
  try {
    const { MongoMemoryReplSet } = serverRequire('mongodb-memory-server');
    const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    closers.push(() => mongo.stop());
    const uri = mongo.getUri('session_demo');
    await seed(uri);

    const redis = await startFakeRedis(REDIS_PORT);
    closers.push(() => redis.server.close());

    const api = spawn(process.execPath, ['index.js'], {
      cwd: serverDir,
      env: {
        ...process.env,
        DATABASE_HOST: uri,
        APP_SERVER_PORT: String(API_PORT),
        REDIS_URL: `redis://127.0.0.1:${REDIS_PORT}`,
        JWT_ACCESS_SECRET: 'phase8-browser-access-secret',
        JWT_REFRESH_SECRET: 'phase8-browser-refresh-secret',
        CLIENT_URL: `http://127.0.0.1:${WEB_PORT}`,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    children.push(api);
    api.stdout.on('data', d => process.env.VERBOSE && process.stdout.write(`[server] ${d}`));
    api.stderr.on('data', d => process.env.VERBOSE && process.stderr.write(`[server] ${d}`));
    await waitForApi();

    const web = await startWeb();
    closers.push(() => web.close());

    const { chromium } = loadPlaywright();
    const browser = await chromium.launch({ executablePath: findChromium() });
    closers.push(() => browser.close());
    await flow(browser);
    console.log('\nPASS: refresh token httpOnly cookie, access token in memory, reload keeps session, logout revokes');
  } catch (error) {
    console.error(`\nFAIL: ${error.stack || error.message}`);
    process.exitCode = 1;
  } finally {
    for (const close of closers.reverse()) await Promise.resolve(close()).catch(() => {});
    for (const child of children) child.kill();
    setTimeout(() => process.exit(process.exitCode || 0), 500);
  }
})();
