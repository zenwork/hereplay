# Game platform

**Decision · Option B** — The host runs the game. A free, generic guest app renders each player's screen from data. Installing the guest app once supports every game that uses its existing controls. A guest can play a game they have never seen without downloading it from the internet, owning it or registering an account.

This is the target design. The [MVP plan](../plans/Offline-Game-MVP.md) tracks delivery. See [connectivity](connectivity.md) for joining and [game library](game-library.md) for installation, purchases and updates.

## Responsibilities

| Owner | Contract |
|---|---|
| Game package on the host | One TypeScript module compiled to JavaScript plus local assets. Defines setup, options, rules, outcomes, seat views and presentation. |
| Host app | Loads verified packages, checks ownership locally, owns the match, authenticates connections, assigns seats and saves progress. Keeps full state, randomness and hidden choices on the host. |
| Guest app | Joins a local session, validates and draws a screen with built-in controls, and returns a selected action. Includes no game-specific rules or purchase requirement. |
| Shared renderer | Displays the same screen format for guest, solo, pass-and-play and developer preview. The app owns permission prompts, connection status, exit and handover screens. |

Host and guest describe capabilities. They can share code. Separate store listings are an independent distribution decision.

## From a turn to a screen

The host calls these functions locally. This is the target interface, distinct from the current local game's DOM mount function.

```ts
interface Game<State, Move, View, Options> {
  setup(seats: string[], options: Options, seed: number): State
  apply(state: State, seat: string, move: Move, options: Options): State
  view(state: State, seat: string): View
  render(view: View): PlayerScreen
}
```

1. The session selects the seat from the authenticated connection. The game builds an explicit view for that seat, including a safe waiting view for inactive players. Copy only fields the player may see. Never serialize the game state, even inside hidden controls.
2. The game converts that view to a screen. The session validates it and adds session, round and revision information. Send it only to that seat. For local play, pass it to the same renderer in memory.
3. The guest validates the message before drawing. A tap sends an action identifier, permitted input values and the session, round, revision and unique move ID. The session associates the action with that seat's offered choices. The host checks legality again against the current state.
4. Serialize accepted moves, persist before acknowledgement and send fresh screens. Ignore duplicates and stale turns. For simultaneous bids, allow each eligible seat to commit once in the same open round even if another seat's commit advanced the revision. Reveal only when the rules allow it.
5. After reconnecting, replace the screen with the latest approved seat view. Discard stale messages. Never transmit the move history to reconstruct a guest's screen.

The current session prototype supports round-scoped action IDs for games that declare this capability in their signed package. A seat may submit from an earlier screen revision only while its exact action has remained available since that revision. The host queues at most one move per seat and checks it again before applying it. Each bidding and reveal phase uses distinct IDs for the current round. Turn-based games use the current revision for every move.

Example screen for **Bank or roll** before adding the session envelope

```json
{
  "schema": 1,
  "components": [
    { "type": "heading", "text": "Your turn" },
    { "type": "die", "value": 5 },
    { "type": "score", "label": "Turn total", "value": 23 },
    { "type": "button", "label": "Roll again", "action": "roll" },
    { "type": "button", "label": "Bank 23 points", "action": "bank" }
  ]
}
```

## Renderer and privacy boundaries

- Begin with text, scores, dice, cards, choices, buttons and waiting states. Use named themes, layouts and built-in animations. Support bounded, validated image assets by local ID. Transfer any required assets from the host over the authenticated connection. No external URLs or web fetches.
- Treat all incoming data as untrusted. Allow only known components, properties and input types. Enforce bounds on message size, component count, nesting, text and decoded assets. Render text literally. Reject scripts, markup, arbitrary styles, navigation, native commands and executable content. The guest never loads a game package or exposes a native bridge to the host.
- Negotiate protocol and screen versions and supported controls before assigning a seat. Use a compatible presentation if available. If essential controls are missing, explain the incompatibility before play and offer shared-device play. Never silently omit a required choice or fetch code to implement it.
- Keep guest screens, assets and credentials in memory for the session. Hide private screens on backgrounding, disconnect, handover or pause. Clear them on exit. Keep credentials out of saves and logs.
- A new game, theme, rule or major edition using existing capabilities requires no app release. A genuinely new runtime or renderer capability may require an app update. Keep compatible installed games usable while offline.

## Independent game development

The developer must be able to run rules, preview all seats, change games and repeat seeded matches on a laptop without building or installing either app. A real Android phone connected by USB debugging must be able to play one selected seat in its browser with no hotspot or installed here-play software. Use the same rules, screen schema and renderer as the game under test. Keep the developer dashboard and its unrestricted seat controls on the laptop.

The [developer workflow](../README.md#develop-games-without-installing-here-play) uses local source modules and synthetic test data. Its trusted loopback transport is separate from the installed guest connection and cannot establish production security or hotspot performance.

## Acceptance

- Install the same guest build on Android and iPhone. Play both pilot games with that build, including a game added to the host after guest installation.
- Inspect actual messages for every seat. No random seed, unrevealed bid, other hand, deck order or hidden state may cross the connection. In **Unique bid**, show only commitment status to other seats until reveal.
- Reject malformed screens, oversized assets, unsupported controls and actions from the wrong seat. Verify no script runs, external request occurs or device permission changes.
- Switch a local preview between seats and compare it with the corresponding guest screens. The same permitted actions and results must appear.
