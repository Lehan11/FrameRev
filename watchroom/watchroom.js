'use strict';
const $ = id => document.getElementById(id);
let roomId = new URLSearchParams(location.search).get('room');
let auth = null, state = null, receivedAt = 0, player = null, playerReady = false, enabled = false, loadedVideo = '', connected = false, streamAbort = null, generation = 0, endedVideo = false;
let commandPending = false, hostSettlingUntil = 0, chatSending = false;
let renderedMessages = new Set();
function message(text, error = false) { $('status').textContent = text; $('status').classList.toggle('error', error); }
function videoId(value) {
  try {
    const url = new URL(value.trim());
    if (!['https:', 'http:'].includes(url.protocol)) throw Error();
    const host = url.hostname.toLowerCase();
    let id;
    if (host === 'youtu.be') id = url.pathname.split('/')[1];
    else if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(host)) id = url.pathname === '/watch' ? url.searchParams.get('v') : /^\/(shorts|embed)\//.test(url.pathname) ? url.pathname.split('/')[2] : '';
    if (/^[\w-]{11}$/.test(id || '')) return id;
  } catch {}
  throw Error('Paste a valid YouTube video link.');
}
async function request(url, data, authorized = false) {
  const response = await fetch(url, { method: data === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', ...(authorized ? { Authorization: 'Bearer ' + auth.token } : {}) }, body: data === undefined ? undefined : JSON.stringify(data), signal: AbortSignal.timeout(10000) });
  const result = await response.json().catch(() => ({ error: 'The room server is not responding.' }));
  if (!response.ok) throw Error(result.error || 'The action could not be completed.');
  return result;
}
function targetTime() { return state ? state.time + (state.playing ? (performance.now() - receivedAt) / 1000 : 0) : 0; }
function formatTime(seconds) { const s = Math.max(0, Math.floor(seconds)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function updateControls() {
  $('hostControls').querySelectorAll('button,input').forEach(el => el.disabled = !connected || !playerReady || !enabled);
  $('chatSend').disabled = !connected || chatSending;
}
function receive(value) {
  if (state && value.revision < state.revision) return;
  state = value; receivedAt = performance.now();
  $('memberCount').textContent = state.members.filter(m => m.online).length + ' online';
  $('members').replaceChildren(...state.members.map(m => {
    const li = document.createElement('li'), avatar = document.createElement('span'), detail = document.createElement('span'), label = document.createElement('strong'), info = document.createElement('small'), dot = document.createElement('span');
    avatar.className = 'member-avatar'; avatar.textContent = m.name.slice(0, 1).toLocaleUpperCase('en');
    detail.className = 'member-detail'; label.textContent = m.name;
    info.textContent = (m.host ? 'Host' : 'Viewer') + ' · ' + (m.online ? 'Online' : 'Disconnected');
    dot.className = 'member-online' + (m.online ? '' : ' offline');
    detail.append(label, info); li.append(avatar, detail, dot); return li;
  }));
  renderChat(state.messages || []);
  sync();
}
function renderChat(messages) {
  const log = $('chatMessages');
  const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
  $('chatEmpty').hidden = messages.length > 0;
  for (const item of messages) {
    if (renderedMessages.has(item.id)) continue;
    const article = document.createElement('article'), name = document.createElement('strong'), time = document.createElement('time'), text = document.createElement('p');
    article.className = 'chat-message'; article.dataset.messageId = item.id;
    name.textContent = item.name + (item.host ? ' · Host' : '');
    time.dateTime = new Date(item.sentAt).toISOString(); time.textContent = new Date(item.sentAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    text.textContent = item.text; article.append(name, time, text); log.append(article); renderedMessages.add(item.id);
  }
  const retained = new Set(messages.map(item => item.id));
  for (const child of [...log.children]) if (!retained.has(child.dataset.messageId)) child.remove();
  renderedMessages = retained;
  if (atBottom) log.scrollTop = log.scrollHeight;
}
function sync() {
  if (!state || !playerReady) return;
  if (loadedVideo !== state.video) {
    loadedVideo = state.video; endedVideo = false;
    player.cueVideoById({ videoId: loadedVideo, startSeconds: targetTime() });
    $('playerMessage').textContent = enabled ? 'The video is ready. Use the shared controls to start playback.' : 'Press Join playback to allow playback with sound.';
    return;
  }
  $('time').textContent = formatTime(targetTime());
  const actualState = player.getPlayerState();
  // The host's player is the source of truth, never pause it from an old snapshot.
  // This also captures the native YouTube play/pause/seek controls.
  if (auth?.host && connected && actualState === 1 && !enabled) {
    enabled = true; $('enablePlayer').hidden = true; updateControls();
  }
  if (!enabled || !connected) return;
  if (auth?.host) {
    if (commandPending || performance.now() < hostSettlingUntil) return;
    const now = player.getCurrentTime();
    if (actualState === 1 && !state.playing) command('play', { time: now });
    else if ((actualState === 2 || actualState === 0) && state.playing) command('pause', { time: now });
    else if ([1, 2].includes(actualState) && Math.abs(now - targetTime()) > 2) command('seek', { time: now });
    return;
  }
  if (actualState === 3) return; // Buffering: retry on the next update.
  let wanted = targetTime();
  const duration = player.getDuration();
  if (duration > 0) wanted = Math.min(wanted, duration);
  if (duration > 0 && wanted >= duration - .4 && state.playing) {
    if (auth.host && !endedVideo) { endedVideo = true; command('pause', { time: duration }); }
    return;
  }
  if (wanted < duration - 1) endedVideo = false;
  if (Math.abs(player.getCurrentTime() - wanted) > 1.5) player.seekTo(wanted, true);
  if (state.playing && actualState !== 1) player.playVideo();
  else if (!state.playing && (actualState === 1 || actualState === 3)) player.pauseVideo();
}
function loadPlayer() {
  const create = () => {
    player = new YT.Player('player', { width: '100%', height: '100%', playerVars: { playsinline: 1, origin: location.origin }, events: {
      onReady() { playerReady = true; $('enablePlayer').disabled = false; updateControls(); sync(); },
      onAutoplayBlocked() { enabled = false; $('enablePlayer').hidden = false; $('enablePlayer').textContent = 'Enable playback'; $('playerMessage').textContent = 'Your browser blocked autoplay. Press the button to continue.'; updateControls(); },
      onError(event) {
        const errors = { 2: 'The video link is invalid.', 5: 'This video cannot play in this browser.', 100: 'The video has been removed, is private, or could not be found.', 101: 'The video owner does not allow playback on other websites.', 150: 'The video owner does not allow playback on other websites.', 153: 'YouTube could not verify this site. Open the page through the server URL rather than as a local file.' };
        $('playerMessage').textContent = errors[event.data] || 'The video could not be opened. Try another video.';
        enabled = false; $('enablePlayer').hidden = false; updateControls();
      }
    }});
  };
  if (window.YT?.Player) create();
  else {
    window.onYouTubeIframeAPIReady = create;
    const script = document.createElement('script'); script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => { $('playerMessage').textContent = 'YouTube could not load. Check your internet connection and refresh the page.'; };
    document.head.append(script);
  }
}
async function connect(myGeneration) {
  while (auth && generation === myGeneration) {
    try {
      streamAbort = new AbortController();
      const response = await fetch('/api/rooms/' + roomId + '/events', { headers: { Authorization: 'Bearer ' + auth.token }, signal: streamAbort.signal });
      if (!response.ok) {
        const result = await response.json();
        if ([401, 404].includes(response.status)) {
          message(result.error, true); connected = false; enabled = false;
          sessionStorage.removeItem('watchroom:' + roomId); auth = null;
          $('room').hidden = true; $('setup').hidden = false;
          $('enablePlayer').hidden = false; updateControls();
          if (playerReady) player.pauseVideo();
          return;
        }
        throw Error(result.error);
      }
      connected = true; updateControls(); message(auth.host ? 'Your room is ready. Share the link; you control playback.' : 'Connected to the room. Playback follows the host.');
      const reader = response.body.getReader(), decoder = new TextDecoder(); let buffer = '';
      while (generation === myGeneration) {
        const { value, done } = await reader.read(); if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let end;
        while ((end = buffer.indexOf('\n\n')) >= 0) {
          const event = buffer.slice(0, end); buffer = buffer.slice(end + 2);
          if (event.startsWith('data: ')) receive(JSON.parse(event.slice(6)));
        }
      }
    } catch (error) { if (generation !== myGeneration) return; }
    if (generation !== myGeneration) return;
    connected = false; updateControls(); if (playerReady) player.pauseVideo();
    message('Connection lost. Reconnecting…', true);
    await new Promise(resolve => setTimeout(resolve, 2500));
  }
}
function enter(result) {
  $('trailerEmbed').replaceChildren(); // Stop solo playback before joining the room.
  auth = { token: result.token, host: result.host }; roomId = result.state.id;
  sessionStorage.setItem('watchroom:' + roomId, JSON.stringify(auth));
  history.replaceState(null, '', '?room=' + roomId);
  $('setup').hidden = true; $('room').hidden = false; $('hostControls').hidden = !auth.host;
  $('role').textContent = auth.host ? 'YOU ARE THE HOST' : 'WATCH ROOM';
  $('invite').value = location.href;
  $('shareHint').textContent = ['localhost','127.0.0.1'].includes(location.hostname) ? 'This localhost link only works on this computer. To share on the same network, open the site using this computer’s local IP address. Internet sharing requires a public server or tunnel.' : 'Share this link with friends who can access the server.';
  receive(result.state); updateControls(); if (!player) loadPlayer(); connect(++generation);
}
$('roomForm').addEventListener('submit', async event => {
  event.preventDefault(); $('submitRoom').disabled = true;
  try {
    const data = { name: $('name').value.trim() };
    if (!roomId) data.video = videoId($('video').value);
    const result = await request(roomId ? '/api/rooms/' + roomId + '/join' : '/api/rooms', data);
    enter(result);
  } catch (error) { message(error.message, true); } finally { $('submitRoom').disabled = false; }
});
async function command(action, extra = {}) {
  if (!auth?.host || !connected || commandPending) return;
  commandPending = true;
  hostSettlingUntil = performance.now() + 1200;
  if (playerReady) {
    if (action === 'play') player.playVideo();
    if (action === 'pause') player.pauseVideo();
    if (action === 'seek') player.seekTo(extra.time, true);
  }
  const timing = action === 'play' || action === 'pause' ? { time: player.getCurrentTime() } : {};
  try { receive(await request('/api/rooms/' + roomId + '/command', { action, ...timing, ...extra }, true)); }
  catch (error) { message(error.message, true); }
  finally { commandPending = false; }
}
$('enablePlayer').onclick = () => {
  if (!playerReady) return;
  enabled = true; player.playVideo(); $('enablePlayer').hidden = true;
  $('playerMessage').textContent = auth.host ? 'You can manage shared playback using the controls below.' : 'You are ready. Playback will sync with the host.';
  updateControls();
  if (auth.host) command('play', { time: player.getCurrentTime() });
  else {
    $('playerMessage').textContent = state.playing ? 'Syncing with the host.' : 'You are ready. Waiting for the host to start the video.';
    setTimeout(sync, 500);
  }
};
$('chatForm').onsubmit = async event => {
  event.preventDefault();
  const text = $('chatInput').value.trim();
  if (!text || !connected || chatSending) return;
  chatSending = true; updateControls(); $('chatStatus').textContent = '';
  try {
    await request('/api/rooms/' + roomId + '/chat', { text }, true);
    if ($('chatInput').value.trim() === text) $('chatInput').value = '';
    $('chatStatus').textContent = 'Sent.';
  } catch (error) { $('chatStatus').textContent = error.message; }
  finally { chatSending = false; updateControls(); }
};
$('chatInput').addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); $('chatForm').requestSubmit(); }
});
$('play').onclick = () => command('play');
$('pause').onclick = () => command('pause');
$('seekForm').onsubmit = event => { event.preventDefault(); const duration = player.getDuration(); command('seek', { time: Math.min(Number($('seek').value), duration || 604800) }); };
$('changeForm').onsubmit = event => { event.preventDefault(); try { command('video', { video: videoId($('changeVideo').value) }); } catch (error) { message(error.message, true); } };
$('copy').onclick = async () => { try { await navigator.clipboard.writeText($('invite').value); message('Room link copied.'); } catch { $('invite').select(); message('The link is selected. Press Ctrl+C to copy it.'); } };
$('leave').onclick = async () => {
  try { await request('/api/rooms/' + roomId + '/leave', {}, true); } catch {}
  generation++; auth = null; streamAbort?.abort(); sessionStorage.removeItem('watchroom:' + roomId); location.href = 'watchroom.html';
};
setInterval(sync, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });

// Only known film slugs can select a trailer; room invitations take precedence.
function prepareTrailer() {
  const trailers = {"interstellar":{"title":"Interstellar","video":"2LqzF5WauAw"},"inception":{"title":"Inception","video":"YoHD9XEInc0"},"truman-show":{"title":"The Truman Show","video":"GYj2m1yVpGU"}};
  const slug = new URLSearchParams(location.search).get('film');
  if (roomId || !Object.hasOwn(trailers, slug)) return;
  const movie = trailers[slug];
  $('video').value = 'https://www.youtube.com/watch?v=' + movie.video;
  $('formTitle').textContent = movie.title + ' trailer — watch together';
  $('trailerTitle').textContent = movie.title + ' — Trailer';
  $('trailerYoutube').href = $('video').value;
  const iframe = document.createElement('iframe');
  iframe.src = 'https://www.youtube.com/embed/' + movie.video + '?playsinline=1';
  iframe.title = movie.title + ' trailer';
  iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
  iframe.allowFullscreen = true;
  iframe.referrerPolicy = 'strict-origin-when-cross-origin';
  $('trailerEmbed').replaceChildren(iframe);
  $('trailerPreview').hidden = false;
}
prepareTrailer();

(async () => {
  if (location.protocol === 'file:') { message('To watch together, run start-watchroom.cmd in the FrameRev folder, then open http://localhost:3000.', true); return; }
  if (roomId && !/^[a-f0-9]{10}$/.test(roomId)) { message('Invalid room link. Create a new room.', true); $('newRoom').hidden = false; return; }
  if (roomId) { $('formTitle').textContent = 'Join your friends in their room'; $('videoField').hidden = true; $('submitRoom').textContent = 'Join room'; $('newRoom').hidden = false; }
  else $('video').required = true;
  try {
    const health = await request('/api/health'); if (!health.ok) throw Error();
    $('submitRoom').disabled = false;
    message(roomId ? 'Enter your name to join.' : 'Ready. Create your room using a YouTube link.');
    const stored = roomId && sessionStorage.getItem('watchroom:' + roomId);
    if (stored) {
      try { auth = JSON.parse(stored); } catch { sessionStorage.removeItem('watchroom:' + roomId); return; }
      // Reconnect with the stored membership; the server validates the token.
      $('setup').hidden = true; $('room').hidden = false; $('hostControls').hidden = !auth.host;
      $('role').textContent = auth.host ? 'YOU ARE THE HOST' : 'WATCH ROOM'; $('invite').value = location.href;
      $('shareHint').textContent = 'Share the link with friends who can access the server. localhost only works on this computer.';
      loadPlayer(); updateControls(); connect(++generation);
    }
  } catch { message('The room server is unavailable. Run start-watchroom.cmd in the FrameRev folder and open http://localhost:3000. GitHub Pages alone cannot run the room server.', true); }
})();
