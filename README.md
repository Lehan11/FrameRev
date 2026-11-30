# FrameRev & WatchRoom

A movie discovery, review, and watch-together website developed by Mete for the YBS215 web design project.

## Project purpose

FrameRev helps visitors explore movie plots, genres, release dates, directors, and casts. Sample reviews introduce each movie without revealing major plot twists. WatchRoom is the companion section for watching YouTube videos together and chatting in a shared room.

## Pages

| File | Content |
|---|---|
| `index.html` | Homepage and selected movies |
| `movies.html` | Movie collection |
| `interstellar.html` | Interstellar information and sample review |
| `inception.html` | Inception information and sample review |
| `truman-show.html` | The Truman Show information and sample review |
| `about.html` | About the project and its developer |
| `watchroom/watchroom.html` | Trailer preview, shared viewing room, participant list, and chat |

The **Watch trailer** links on the homepage, collection, and movie detail pages open the selected trailer in WatchRoom. Visitors can watch it on their own or create a room with that video already selected.

## Technologies

- HTML5 for page content, navigation, and forms.
- CSS for the midnight blue palette, movie cards, and responsive layouts.
- JavaScript for YouTube player controls, forms, and live room updates.
- Node.js for serving static files and the room API.
- YouTube IFrame Player API for playing videos directly from YouTube; this use does not require a YouTube API key.
- Server-Sent Events (SSE) for sending room state and chat updates from the server to browsers.
- ngrok (optional) for temporarily exposing the local server to the internet.

## Run locally

Install Node.js **20 or later** and make sure it is available on your command line. The project has no external npm dependencies.

```sh
npm start
```

Open `http://localhost:3000` in your browser. On Windows, you can also run `start-watchroom.cmd`. Double-clicking an HTML file does not start the room server.

## Using a room

1. Open WatchRoom and enter your display name and a YouTube video link.
2. Select **Create room**.
3. Share the room link with friends. To test on one computer, use another browser or a private window.
4. Each participant selects **Join playback** to enable their player.
5. The host controls the video using the YouTube player or the shared control panel. Other participants follow the host's playback state.
6. The participant list shows roles and connection status. In chat, Enter sends a message and Shift+Enter inserts a new line.

## How shared playback works

Each participant receives the video directly from YouTube; the FrameRev server does not transmit video files. The server stores the selected video ID, playback state, playback position, and the time of the latest update.

The host sends commands to the server through HTTP POST requests. The server authenticates membership and accepts playback commands only from the host. It sends the updated room state to participants through SSE and also broadcasts updates every two seconds. Browsers check playback positions and correct drift. Network delays, ads, buffering, and background tabs can cause temporary differences; synchronization is not guaranteed to be frame-accurate.

Rooms and chat history are stored **in memory**. There is no database. Restarting the server clears all rooms and messages. Rooms with no connected participants for an hour are removed.

## Participants and chat

The participant list shows each display name, host/viewer role, and connection status. A chat sender's name comes from their server-side membership; submitting another name does not change their identity. Messages are displayed as text rather than executed as HTML.

- Up to 500 characters per message.
- The latest 100 messages are retained per room.
- Rapid message sending is rate-limited.
- Anyone with the room link can join; there is no separate account or password system.

## Temporary internet sharing from one panel

1. Download the official ngrok Windows application and place it at `tools/ngrok.exe`. The `tools` folder is excluded from Git.
2. Run `ONLINE-BASLAT.cmd`.
3. On first use, enter your own ngrok authtoken in the hidden input prompt. The launcher stores it outside the project in a file encrypted for your Windows account: `%USERPROFILE%\Documents\Codex\FrameRev-Local\ngrok-token.txt`.
4. The launcher starts the local server and tunnel or reuses suitable running processes. It checks public access, then opens the website in your browser.
5. Create a room from the public HTTPS address and share the room link. A `localhost` address on a friend's computer does not point to your server.

Keep the panel and computer running. Ctrl+C stops processes started by this launcher. Processes opened separately must be closed in their own windows. `share-watchroom.cmd` forwards to the same launcher. The ngrok token, encrypted token file, and ngrok executable are not included in this repository.

## GitHub and deployment

This repository stores the source code. Uploading it to GitHub does not automatically run the Node.js server. GitHub Pages can serve FrameRev's static pages and trailer previews, but shared playback and chat require a separate running Node.js server. The current room client and API are designed to run on the same origin. Using Pages with a separate server requires additional configuration.

## Tests

```sh
npm test
```

Tests cover YouTube link validation, preventing stale room state from stopping host playback, player synchronization, room permissions, HTTP/SSE communication, chat validation, and message history. Actual YouTube audio and video playback should also be checked in a browser.

## Limitations and sources

This is a student project. The server supports up to 100 rooms and 20 members per room. Live streams, persistent accounts, automatic host transfer, and persistent chat history are not included in this version. YouTube videos that block embedding or restrict access may not play.

See `SOURCES.txt` for movie information, posters, and trailer links. Reviews are sample text, not user-submitted reviews or real audience ratings.
