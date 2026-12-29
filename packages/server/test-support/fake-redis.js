// A small in-memory Redis for the browser flow, speaking RESP2 over TCP. It knows only the commands
// the server uses for its token blacklist and rate limiter; any other command gets an error reply.
const net = require('node:net');

function parse(buffer) {
  // Returns [args, bytesUsed] for one complete command array, or null when more bytes are needed.
  if (buffer[0] !== 0x2a) {
    const end = buffer.indexOf('\r\n');
    if (end === -1) return null;
    return [buffer.toString('utf8', 0, end).split(' ').filter(Boolean), end + 2];
  }
  let pos = buffer.indexOf('\r\n');
  if (pos === -1) return null;
  const count = Number(buffer.toString('utf8', 1, pos));
  pos += 2;
  const args = [];
  for (let i = 0; i < count; i += 1) {
    const lineEnd = buffer.indexOf('\r\n', pos);
    if (lineEnd === -1) return null;
    const length = Number(buffer.toString('utf8', pos + 1, lineEnd));
    const start = lineEnd + 2;
    if (buffer.length < start + length + 2) return null;
    args.push(buffer.toString('utf8', start, start + length));
    pos = start + length + 2;
  }
  return [args, pos];
}

const bulk = value => (value === null ? '$-1\r\n' : `$${Buffer.byteLength(value)}\r\n${value}\r\n`);

function startFakeRedis(port) {
  const data = new Map();
  const expiry = new Map();

  const alive = key => {
    const at = expiry.get(key);
    if (at !== undefined && at <= Date.now()) {
      data.delete(key);
      expiry.delete(key);
    }
    return data.has(key);
  };

  const run = args => {
    const [name, ...rest] = args;
    switch (name.toUpperCase()) {
      case 'PING':
        return '+PONG\r\n';
      case 'CLIENT':
      case 'SELECT':
      case 'QUIT':
        return '+OK\r\n';
      case 'GET':
        return alive(rest[0]) ? bulk(data.get(rest[0])) : bulk(null);
      case 'SET':
        data.set(rest[0], rest[1]);
        expiry.delete(rest[0]);
        return '+OK\r\n';
      case 'SETEX':
        data.set(rest[0], rest[2]);
        expiry.set(rest[0], Date.now() + Number(rest[1]) * 1000);
        return '+OK\r\n';
      case 'DEL': {
        const removed = rest.filter(key => alive(key) && data.delete(key)).length;
        return `:${removed}\r\n`;
      }
      case 'EXISTS':
        return `:${rest.filter(alive).length}\r\n`;
      case 'EXPIRE':
        if (!alive(rest[0])) return ':0\r\n';
        expiry.set(rest[0], Date.now() + Number(rest[1]) * 1000);
        return ':1\r\n';
      case 'TTL': {
        if (!alive(rest[0])) return ':-2\r\n';
        const at = expiry.get(rest[0]);
        return `:${at === undefined ? -1 : Math.max(Math.ceil((at - Date.now()) / 1000), 0)}\r\n`;
      }
      case 'INCR': {
        const next = (alive(rest[0]) ? Number(data.get(rest[0])) : 0) + 1;
        data.set(rest[0], String(next));
        return `:${next}\r\n`;
      }
      case 'KEYS': {
        const parts = rest[0].split('*').map(part => part.replace(/[^A-Za-z0-9:_-]/g, c => String.fromCharCode(92) + c));
        const pattern = new RegExp('^' + parts.join('.*') + '$');
        const keys = [...data.keys()].filter(key => alive(key) && pattern.test(key));
        return `*${keys.length}\r\n${keys.map(bulk).join('')}`;
      }
      default:
        return `-ERR unknown command '${name}'\r\n`;
    }
  };

  const server = net.createServer(socket => {
    let pending = Buffer.alloc(0);
    socket.on('data', chunk => {
      pending = Buffer.concat([pending, chunk]);
      for (let parsed = parse(pending); parsed; parsed = parse(pending)) {
        const [args, used] = parsed;
        pending = pending.subarray(used);
        socket.write(run(args));
      }
    });
    socket.on('error', () => {});
  });

  return new Promise(resolve => server.listen(port, '127.0.0.1', () => resolve({ server, data, port: server.address().port })));
}

module.exports = { startFakeRedis };
