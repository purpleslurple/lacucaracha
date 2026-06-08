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
