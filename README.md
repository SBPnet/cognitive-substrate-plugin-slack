# @cognitive-substrate/plugin-slack

Slack ingestion plugin for [cognitive-substrate](https://github.com/SBPnet/cognitive-substrate).

Handles `slack_thread` events: maps Slack message events to `ExperienceEvent` objects and provides a Hono webhook receiver for the Slack Events API.

## How it works

```
Slack Events API  →  POST /api/webhooks/slack_thread  →  Kafka: telemetry.logs.raw
                                                          ↓
                                              ingest-worker + this plugin
                                                          ↓
                                              OpenSearch: experience_events
```

## Installation

```bash
npm install @cognitive-substrate/plugin-slack
```

Peer dependencies (provided by the host cognitive-substrate deployment):

- `@cognitive-substrate/core-types`
- `@cognitive-substrate/kafka-bus`
- `@cognitive-substrate/plugin-loader`
- `hono`

## Usage

Set the environment variable on both the **ingest-worker** and the **API**:

```
CS_PLUGINS=@cognitive-substrate/plugin-slack
```

The ingest-worker will load the mapper; the API will mount the webhook receiver at
`/api/webhooks/slack_thread`.

## Webhook configuration

In your Slack app settings, go to **Event Subscriptions** and set the request URL to:

```
https://<your-api-host>/api/webhooks/slack_thread
```

Subscribe to bot events: `message.channels`, `reaction_added`.

Set `SLACK_SIGNING_SECRET` in the API's environment to the signing secret from your
Slack app's **Basic Information** page.

## Importance scoring

| Signal | Weight |
|--------|--------|
| Reactions | Up to 0.6 (capped at 20 reactions) |
| Participants | Up to 0.4 (capped at 10 participants) |

## Development

```bash
npm install
npm run typecheck
npm run build
```
