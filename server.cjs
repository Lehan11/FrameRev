// Dependency-free room service and static website server. Node.js 20+.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const rooms = new Map();
const clients = new Map();
const root = __dirname;
const token = () => crypto.randomBytes(24).toString('hex');
const fail = (status, message) => Object.assign(new Error(message), { status });
const position = room => room.time + (room.playing ? (Date.now() - room.updatedAt) / 1000 : 0);
function snapshot(room) {
  return { id: room.id, video: room.video, playing: room.playing, time: position(room), serverNow: Date.now(), revision: room.revision, messages: room.messages, members: [...room.members.values()].map(m => ({ name: m.name, host: m.host, online: m.streams.size > 0 })) };
}
function broadcast(room) {
  const data = `data: ${JSON.stringify(snapshot(room))}\n\n`;
  for (const m of room.members.values()) for (const stream of m.streams) stream.write(data);
}
function reply(res, status, data) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); }
async function body(req) {
  let value = '';
  for await (const chunk of req) { value += chunk; if (value.length > 4096) throw fail(413, 'The request is too large.'); }
  try { return JSON.parse(value || '{}'); } catch { throw fail(400, 'Invalid request.'); }
}
function name(value) { if (typeof value !== 'string' || !value.trim() || value.trim().length > 30) throw fail(400, 'Your name must contain 1–30 characters.'); return value.trim(); }
function video(value) { if (typeof value !== 'string' || !/^[\w-]{11}$/.test(value)) throw fail(400, 'Choose a valid YouTube video.'); return value; }
const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      // Same-origin browser requests only. No public cross-origin control endpoint.
      if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) throw fail(403, 'Requests from another origin are not allowed.');
      if (req.method === 'POST') {
        const key = req.socket.remoteAddress;
        const bucket = clients.get(key) || { count: 0, until: Date.now() + 60000 };
        if (Date.now() > bucket.until) { bucket.count = 0; bucket.until = Date.now() + 60000; }
        clients.set(key, bucket);
        if (++bucket.count > 180) throw fail(429, 'Too many requests. Please wait a moment.');
      }
      if (url.pathname === '/api/health' && req.method === 'GET') return reply(res, 200, { ok: true });
      if (url.pathname === '/api/rooms' && req.method === 'POST') {
        if (rooms.size >= 100) throw fail(503, 'All rooms are occupied. Please try again later.');
        const data = await body(req), hostName = name(data.name), selectedVideo = video(data.video);
        const id = crypto.randomBytes(5).toString('hex'), secret = token();
        const room = { id, video: selectedVideo, time: 0, playing: false, updatedAt: Date.now(), touched: Date.now(), revision: 0, messages: [], members: new Map([[secret, { name: hostName, host: true, streams: new Set(), seen: Date.now() }]]) };
        rooms.set(id, room);
        return reply(res, 201, { token: secret, host: true, state: snapshot(room) });
      }
      const match = url.pathname.match(/^\/api\/rooms\/([a-f0-9]{10})\/(join|events|command|leave|chat)$/);
      if (!match) throw fail(404, 'Address not found.');
      const room = rooms.get(match[1]);
      if (!room) throw fail(404, 'The room was not found or has expired. Create a new room.');
      const action = match[2];
      if (action === 'join' && req.method === 'POST') {
        if (room.members.size >= 20) throw fail(409, 'This room can hold up to 20 participants.');
        const data = await body(req), secret = token();
        room.members.set(secret, { name: name(data.name), host: false, streams: new Set(), seen: Date.now() });
        room.touched = Date.now(); broadcast(room);
        return reply(res, 200, { token: secret, host: false, state: snapshot(room) });
      }
      const secret = (req.headers.authorization || '').replace(/^Bearer /, '');
      const member = room.members.get(secret);
      if (!member) throw fail(401, 'Your session has ended. Rejoin the room.');
      member.seen = room.touched = Date.now();
      if (action === 'events' && req.method === 'GET') {
        if (member.streams.size >= 3) throw fail(409, 'Too many connections.');
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'Connection': 'keep-alive', 'X-Accel-Buffering': 'no' });
        member.streams.add(res); broadcast(room);
        res.on('close', () => { member.streams.delete(res); member.seen = Date.now(); broadcast(room); });
        return;
      }
      if (action === 'leave' && req.method === 'POST') {
        for (const stream of member.streams) stream.end();
        room.members.delete(secret);
        if (member.host) { room.time = position(room); room.updatedAt = Date.now(); room.playing = false; }
        broadcast(room); return reply(res, 200, { ok: true });
      }
      if (action === 'chat' && req.method === 'POST') {
        const data = await body(req);
        if (typeof data.text !== 'string' || !data.text.trim() || data.text.trim().length > 500) throw fail(400, 'Messages must contain 1–500 characters.');
        if (member.lastMessage && Date.now() - member.lastMessage < 750) throw fail(429, 'Please wait a moment before sending another message.');
        member.lastMessage = Date.now();
        const message = { id: crypto.randomUUID(), name: member.name, host: member.host, text: data.text.trim(), sentAt: Date.now() };
        room.messages.push(message);
        if (room.messages.length > 100) room.messages.shift();
        broadcast(room); return reply(res, 201, { ok: true });
      }
      if (action === 'command' && req.method === 'POST') {
        if (!member.host) throw fail(403, 'Only the host can control shared playback.');
        const data = await body(req);
        if (!['play', 'pause', 'seek', 'video'].includes(data.action)) throw fail(400, 'Invalid action.');
        if (data.action === 'video') { room.video = video(data.video); room.time = 0; room.playing = false; }
        else {
          const time = data.time === undefined ? position(room) : data.time;
          if (typeof time !== 'number' || !Number.isFinite(time) || time < 0 || time > 604800) throw fail(400, 'Invalid playback time.');
          room.time = time;
          if (data.action === 'play') room.playing = true;
          if (data.action === 'pause') room.playing = false;
        }
        room.updatedAt = Date.now(); room.revision++; broadcast(room);
        return reply(res, 200, snapshot(room));
      }
      throw fail(405, 'Unsupported action.');
    }
    if (!['GET', 'HEAD'].includes(req.method)) throw fail(405, 'Unsupported action.');
    const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const full = path.resolve(root, '.' + rel);
    const ext = path.extname(full).toLowerCase();
    const types = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.jpg':'image/jpeg', '.png':'image/png', '.svg':'image/svg+xml', '.ico':'image/x-icon' };
    if (!full.startsWith(root + path.sep) || !types[ext] || !fs.existsSync(full) || !fs.statSync(full).isFile()) throw fail(404, 'File not found.');
    res.writeHead(200, { 'Content-Type': types[ext], 'Cache-Control': 'no-cache' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(full).pipe(res);
  } catch (error) { if (!res.headersSent) reply(res, error.status || 500, { error: error.status ? error.message : 'Server error.' }); else res.end(); }
});
const heartbeat = setInterval(() => {
  for (const [id, room] of rooms) {
    let online = false;
    for (const [secret, m] of room.members) {
      if (m.streams.size) online = true;
      else if (!m.host && Date.now() - m.seen > 120000) room.members.delete(secret);
    }
    if (online) room.touched = Date.now();
    if (Date.now() - room.touched > 3600000) rooms.delete(id);
    else broadcast(room);
  }
  for (const [key, b] of clients) if (Date.now() > b.until) clients.delete(key);
}, 2000);
heartbeat.unref();
if (require.main === module) server.listen(Number(process.env.PORT) || 3000, '0.0.0.0', () => console.log('FrameRev: http://localhost:' + server.address().port + '/watchroom/watchroom.html'));
module.exports = { server, rooms, heartbeat };
