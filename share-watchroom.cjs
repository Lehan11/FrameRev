const { spawn } = require('node:child_process');
const path = require('node:path');
let ownedServer, tunnel;
function stop() { tunnel?.kill(); ownedServer?.kill(); }
process.on('SIGINT', () => { stop(); process.exit(); });
process.on('SIGTERM', () => { stop(); process.exit(); });
process.on('exit', stop);
async function healthy() {
  try { const r = await fetch('http://127.0.0.1:3000/api/health', { signal: AbortSignal.timeout(1500) }); return r.ok && (await r.json()).ok; } catch { return false; }
}
(async () => {
  if (!process.env.NGROK_AUTHTOKEN?.trim()) throw Error('The ngrok token is empty. Enter the authtoken from your account.');
  if (!await healthy()) {
    const cleanEnv = { ...process.env }; delete cleanEnv.NGROK_AUTHTOKEN;
    ownedServer = spawn(process.execPath, [path.join(__dirname, 'server.cjs')], { cwd: __dirname, stdio: 'inherit', env: cleanEnv, windowsHide: true });
    ownedServer.on('error', error => console.error(error.message));
    for (let i = 0; i < 12 && !await healthy(); i++) await new Promise(r => setTimeout(r, 500));
    if (!await healthy()) throw Error('The WatchRoom server could not start. Check port 3000.');
  }
  console.log('\nWatchRoom is ready. Opening the ngrok connection...');
  console.log('Open the HTTPS address on the Forwarding line. Create a room there and share its link.');
  console.log('Keep this window open. Press Ctrl+C to stop.\n');
  tunnel = spawn(path.join(__dirname, 'tools/ngrok.exe'), ['http', 'http://127.0.0.1:3000', '--inspect=false'], { cwd: __dirname, stdio: 'inherit', windowsHide: true });
  delete process.env.NGROK_AUTHTOKEN;
  tunnel.on('error', error => { console.error(error.message); stop(); process.exitCode = 1; });
  tunnel.on('exit', code => { ownedServer?.kill(); process.exitCode = code || 0; });
})().catch(error => { console.error(error.message); stop(); process.exitCode = 1; });
