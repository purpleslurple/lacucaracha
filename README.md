# La Cucaracha

Game prototype with an external scoreboard boundary. La Cucaracha owns match and
score state; scoreboard clients display the published state.

## Opening Roadmap

- [x] Build the [score contract](docs/scoreboard-contract.md).
- [ ] Build the game against it.
- [ ] Build a mock scoreboard to prove it.
- [ ] Defer Thumb Jam vs. a fresh production scoreboard until the display requirements are real.

## First Integration Target

A score change in the game should update a separate mock scoreboard in real
time. The scoreboard should also restore the current score after a refresh or
reconnect.

For the initial implementation, the intended boundary is a neutral JSON
snapshot plus live updates. Thumb Jam can later consume that contract directly
or through a thin adapter if it remains the right production display.

## How to Run

### Local Offline Play

Open `index.html` directly in a browser. The game has no network dependencies,
so local file play works without a server.

### Installable Offline Play

1. Serve the folder from any static host or local web server.
2. Open the site once while online.
3. Add it to the Home Screen or install it from the browser.
4. Launch it once while still online so the app shell can cache.

After that first cached launch, the installed game should reopen offline.

### Scoreboard Networking Note

The offline service worker uses cache-first handling for normal static `GET`
requests, but it deliberately ignores `/api/` requests and non-`GET` requests.
Keep future live scoreboard reads, event streams, or writes under an `/api/`
path so they always go to the network when the device is online. Avoid serving
live scoreboard data from a static-looking path unless `sw.js` is updated to
bypass that route.
