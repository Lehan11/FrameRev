const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
function client() {
  const nodes = new Map();
  const node = id => { if (!nodes.has(id)) nodes.set(id, { value: '', textContent: '', hidden: false, classList: { toggle() {} }, addEventListener() {}, querySelectorAll: () => [], replaceChildren() {} }); return nodes.get(id); };
  const context = vm.createContext({ document: { getElementById:node, addEventListener() {}, createElement: () => ({}) }, location:{search:'',protocol:'http:',hostname:'localhost'}, URLSearchParams, URL, performance:{now:()=>10000}, setInterval(){}, setTimeout(){}, AbortSignal, fetch: () => new Promise(()=>{}) });
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../watchroom/watchroom.js'),'utf8'), context);
  return { run: code => vm.runInContext(code, context), nodes };
}
test('YouTube link parsing accepts supported formats and rejects lookalike domains', () => {
  const {run} = client();
  for (const link of ['https://youtu.be/M7lc1UVf-VE?t=12','https://www.youtube.com/watch?v=M7lc1UVf-VE','https://youtube.com/shorts/M7lc1UVf-VE']) assert.equal(run(`videoId(${JSON.stringify(link)})`), 'M7lc1UVf-VE');
  for (const link of ['https://youtube.com.evil.test/watch?v=M7lc1UVf-VE','https://youtube.com/watch?v=bad','javascript:alert(1)']) assert.throws(() => run(`videoId(${JSON.stringify(link)})`));
});
test('player catches up, pauses, changes video, and waits for user activation', () => {
  const {run} = client();
  run(`var calls=[]; player={cueVideoById:x=>calls.push(['cue',x.videoId]),getPlayerState:()=>2,getDuration:()=>300,getCurrentTime:()=>0,seekTo:x=>calls.push(['seek',x]),playVideo:()=>calls.push(['play']),pauseVideo:()=>calls.push(['pause'])}; playerReady=true;connected=true;auth={host:false};state={video:'M7lc1UVf-VE',playing:true,time:40};receivedAt=10000;sync();`);
  assert.equal(run('calls[0][0]'), 'cue');
  run('calls=[];sync()'); assert.equal(run('calls.length'), 0);
  run('enabled=true;sync()'); assert.equal(run('calls[0][0]'), 'seek'); assert.equal(run('calls[0][1]'), 40); assert.equal(run('calls[1][0]'), 'play');
  run('calls=[];state.playing=false;player.getPlayerState=()=>1;sync()'); assert.equal(run('calls[1][0]'), 'pause');
  run("calls=[];state.video='dQw4w9WgXcQ';sync()"); assert.equal(run('calls[0][0]'), 'cue');
  run('calls=[];connected=false;sync()'); assert.equal(run('calls.length'), 0);
});
test('host native play is broadcast instead of being paused by an old room snapshot', () => {
  const {run} = client();
  run(`var actions=[], pauses=0; command=(action,extra)=>actions.push({action,...extra});
    player={getPlayerState:()=>1,getCurrentTime:()=>12,pauseVideo:()=>pauses++};
    playerReady=true;connected=true;enabled=false;auth={host:true};loadedVideo='M7lc1UVf-VE';
    state={video:loadedVideo,playing:false,time:0};receivedAt=10000;sync();sync();`);
  assert.equal(run('pauses'), 0);
  assert.equal(run('enabled'), true);
  assert.equal(run('actions[0].action'), 'play');
  assert.equal(run('actions[0].time'), 12);
  run('actions=[];state.playing=true;player.getPlayerState=()=>2;sync()');
  assert.equal(run('actions[0].action'), 'pause');
  run('actions=[];state.playing=true;state.time=0;player.getPlayerState=()=>1;sync()');
  assert.equal(run('actions[0].action'), 'seek');
});
test('host activation starts the room, not only the local player', () => {
  const {run,nodes} = client();
  run(`var actions=[];command=(action,extra)=>actions.push({action,...extra});playerReady=true;auth={host:true};player={playVideo(){},getCurrentTime:()=>8};`);
  nodes.get('enablePlayer').onclick();
  assert.equal(run('actions[0].action'), 'play');
  assert.equal(run('actions[0].time'), 8);
});
