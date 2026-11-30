const {spawn} = require('node:child_process');
const path = require('node:path');
let server, tunnel, stopping = false;
function stop() { if(stopping) return; stopping=true; tunnel?.kill(); server?.kill(); }
process.on('SIGINT',()=>{stop();process.exit(0);});
process.on('SIGTERM',()=>{stop();process.exit(0);});
process.on('exit',stop);
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function json(url,headers={}) {const r=await fetch(url,{headers,signal:AbortSignal.timeout(4000)});if(!r.ok)throw Error('HTTP '+r.status);return r.json();}
async function healthy(){try{return (await json('http://127.0.0.1:3000/api/health')).ok===true;}catch{return false;}}
async function existingTunnel(){
 try {const data=await json('http://127.0.0.1:4040/api/tunnels');return data.tunnels?.find(t=>{
   try {const u=new URL(t.config?.addr);return ['localhost','127.0.0.1'].includes(u.hostname)&&u.port==='3000'&&new URL(t.public_url).protocol==='https:';}catch{return false;}
 })?.public_url;}catch{return null;}
}
function launch(file,args,env=process.env){
 const child=spawn(file,args,{cwd:__dirname,windowsHide:true,env,stdio:['ignore','pipe','pipe']});
 child.on('error',e=>{console.error('Startup error: '+e.message);stop();process.exitCode=1;});
 return child;
}
(async()=>{
 console.log('\nFRAMEREV | ONLINE\n');
 if(!await healthy()){
   console.log('1/3 Starting the website server...');
   const clean={...process.env};delete clean.NGROK_AUTHTOKEN;
   server=launch(process.execPath,[path.join(__dirname,'server.cjs')],clean);
   server.stderr.on('data',()=>{});
   for(let i=0;i<15&&!await healthy();i++)await delay(400);
   if(!await healthy())throw Error('The server could not start. Another application may be using port 3000.');
 }else console.log('1/3 The website server is already running.');
 let url=await existingTunnel();
 if(!url){
   if(!process.env.NGROK_AUTHTOKEN)throw Error('No ngrok token was found. Use ONLINE-BASLAT.cmd.');
   console.log('2/3 Opening the public connection...');
   tunnel=launch(path.join(__dirname,'tools/ngrok.exe'),['http','http://127.0.0.1:3000','--inspect=false','--log=stdout','--log-format=json']);
   // Only report a specific error code; never print raw agent configuration or credentials.
   let failure='';
   const inspect=data=>{const match=data.toString().match(/ERR_NGROK_\d+/);if(match)failure=match[0];};
   tunnel.stdout.on('data',inspect);tunnel.stderr.on('data',inspect);
   for(let i=0;i<40;i++){
     if(tunnel.exitCode!==null)throw Error('ngrok could not connect. '+failure+' Check your account token and any other open ngrok windows.');
     url=await existingTunnel();if(url)break;await delay(750);
   }
   if(!url)throw Error('The public connection timed out. '+failure);
 }else console.log('2/3 Using the existing public connection.');
 delete process.env.NGROK_AUTHTOKEN;
 const check=await json(url+'/api/health',{'ngrok-skip-browser-warning':'1'});
 if(!check.ok)throw Error('The public connection check failed.');
 console.log('3/3 SITE ONLINE\n\nSite: '+url+'\nWatchRoom: '+url+'/watchroom/watchroom.html\n\nOpening the website in your browser. Keep this window open.\nPress Ctrl+C to stop.\n');
 // URL is passed as a process argument, never interpolated into shell code.
 const opener=spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true,stdio:'ignore'});
 opener.on('error',()=>console.log('The browser could not open; use the address above.'));
 // Keep this single control panel alive even when reusing existing processes.
 setInterval(async()=>{if(!await healthy())console.log('The server is unavailable. Close this panel and start it again.');},15000);
})().catch(e=>{console.error('\nERROR: '+e.message);stop();process.exitCode=1;});
