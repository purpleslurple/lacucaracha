# Scoreboard Contract v1

La Cucaracha owns match state. A scoreboard is a read-only client that renders
the latest published score snapshot.

This first contract intentionally publishes full state for every score update.
Clients do not need to replay game commands or understand game rules to recover
after a refresh, reconnect, or missed update.

## Version

- Contract name: `scoreboard`
- Contract version: `1.0`
- Media type: `application/json`
- JSON schema: [`../contract/scoreboard/v1/score-snapshot.schema.json`](../contract/scoreboard/v1/score-snapshot.schema.json)

The `1.0` payload shape is closed and validated strictly. Any payload shape
change, including an added field, requires a new contract version and a
versioned endpoint so existing displays continue receiving valid `1.0` data.

## Snapshot

The current scoreboard state is represented by one `score.snapshot` document:

```json
{
  "contractVersion": "1.0",
  "type": "score.snapshot",
  "match": {
    "id": "demo-match",
    "revision": 7,
    "status": "in_progress",
    "updatedAt": "2026-05-25T23:15:08Z",
    "competitors": [
      {
        "id": "left",
        "displayName": "Left Side",
        "score": 12,
        "position": "left"
      },
      {
        "id": "right",
        "displayName": "Right Side",
        "score": 9,
        "position": "right"
      }
    ]
  }
}
```

### Field Semantics

| Field | Meaning |
| --- | --- |
| `contractVersion` | Payload contract version; always `1.0` for these endpoints. |
| `type` | Payload discriminator; always `score.snapshot` in v1. |
| `match.id` | Stable identifier for the match being displayed. |
| `match.revision` | Monotonically increasing integer for published changes to this match. |
| `match.status` | Match lifecycle state: `not_started`, `in_progress`, `paused`, `final`, or `cancelled`. |
| `match.updatedAt` | UTC timestamp when this revision was published. |
| `match.competitors` | Ordered display entries. Clients preserve this order unless `position` determines layout. |
| `competitors[].id` | Stable competitor identifier within the match. |
| `competitors[].displayName` | Human-facing label to render. |
| `competitors[].score` | Current non-negative integer score. |
| `competitors[].position` | Optional layout hint, such as `left` or `right`; it has no scoring semantics. |

Scoreboards must treat a snapshot as authoritative. They must not infer points,
winners, turns, or game progression from score deltas.

## Read Endpoint

```http
GET /api/scoreboard/v1/matches/{matchId}
Accept: application/json
```

Responses:

| Status | Body |
| --- | --- |
| `200 OK` | Current `score.snapshot` payload. |
| `404 Not Found` | Match is unknown or not published. |

The endpoint returns the latest published snapshot even after a match is
`final` or `cancelled`.

## Live Endpoint

```http
GET /api/scoreboard/v1/matches/{matchId}/events
Accept: text/event-stream
```

The stream uses Server-Sent Events (SSE). On connection, the server sends the
current snapshot immediately, followed by a snapshot whenever published match
state changes.

```text
id: 7
event: score.snapshot
data: {"contractVersion":"1.0","type":"score.snapshot","match":{"id":"demo-match","revision":7,"status":"in_progress","updatedAt":"2026-05-25T23:15:08Z","competitors":[{"id":"left","displayName":"Left Side","score":12,"position":"left"},{"id":"right","displayName":"Right Side","score":9,"position":"right"}]}}

```

SSE rules:

- `id` is the decimal string form of `match.revision`.
- `event` is always `score.snapshot` in v1.
- `data` is a complete payload conforming to the snapshot schema.
- The server may send SSE comment heartbeats; clients ignore them.
- The server may close a stream after a `final` or `cancelled` snapshot.

## Client Rules

1. Fetch the read endpoint on initial display load and render that snapshot.
2. Connect to the live endpoint for subsequent state.
3. Render an incoming snapshot only when its `match.id` matches the displayed
   match and its `match.revision` is greater than the last rendered revision.
4. On stream disconnect, fetch the read endpoint again before reconnecting to
   the stream. This restores missed state without requiring event replay.
5. If a received payload is invalid or has an unsupported contract major
   version, retain the most recent valid display and report the integration
   error.

## Publisher Rules

1. Assign revision `0` when a match is first published.
2. Increment `match.revision` once for every published state change, including
   score, competitor label/order, and status changes.
3. Use a unique `competitors[].id` for each entry in a match.
4. Persist the latest snapshot before publishing it to live listeners.
5. Publish identical data through the read and live endpoints for a given
   revision.
6. Never reuse a revision with different content.

## Out Of Scope For v1

- Game commands or score mutation endpoints
- Authentication and authorization
- Winner, clock, round, and turn presentation
- Historical event replay
- Thumb Jam-specific display fields or transport adapters
