/**
 * Slack Events API webhook receiver.
 *
 * Slack sends signed HTTP POSTs for subscribed events (message, reaction, etc.)
 * and a url_verification challenge on first setup.  Each event is normalized
 * into a raw slack_thread payload and published to TELEMETRY_LOGS_RAW so that
 * plugin-slack (loaded by ingest-worker via CS_PLUGINS) can map it to an
 * ExperienceEvent.
 *
 * Configuring the Slack app:
 *   App settings -> Event Subscriptions -> Request URL:
 *     https://<api-host>/api/slack/webhook
 *   Subscribe to bot events: message.channels, reaction_added
 *   Set SLACK_SIGNING_SECRET in this service's env.
 *
 * Security: Slack signs each request with HMAC-SHA256 over
 *   "v0:<timestamp>:<body>" using the app signing secret.
 *   The signature is in the "x-slack-signature" header.
 *   Requests older than 5 minutes are rejected to prevent replay.
 */

import { Hono } from "hono";
import { createHmac, timingSafeEqual } from "node:crypto";
import { Topics, type CognitiveProducer } from "@cognitive-substrate/kafka-bus";

interface SlackEventPayload {
  readonly type: string;
  readonly challenge?: string;
  readonly event?: {
    readonly type: string;
    readonly channel?: string;
    readonly thread_ts?: string;
    readonly ts?: string;
    readonly text?: string;
    readonly user?: string;
  };
  readonly [key: string]: unknown;
}

export function createSlackWebhookRouter(getProducer: () => CognitiveProducer | null): Hono {
  const router = new Hono();
  const signingSecret = process.env["SLACK_SIGNING_SECRET"];

  router.post("/", async (c) => {
    const rawBody = await c.req.arrayBuffer();
    const bodyBytes = Buffer.from(rawBody);

    if (signingSecret) {
      const timestamp = c.req.header("x-slack-request-timestamp") ?? "";
      const sig = c.req.header("x-slack-signature") ?? "";
      if (!verifySlackSignature(bodyBytes, signingSecret, timestamp, sig)) {
        return c.json({ error: "invalid signature" }, 401);
      }
    }

    let payload: SlackEventPayload;
    try {
      payload = JSON.parse(bodyBytes.toString("utf8")) as SlackEventPayload;
    } catch {
      return c.json({ error: "invalid JSON" }, 400);
    }

    // Slack sends a challenge on initial URL verification -- reflect it back.
    if (payload.type === "url_verification" && payload.challenge) {
      return c.json({ challenge: payload.challenge });
    }

    const ev = payload.event;
    if (!ev || ev.type !== "message") {
      return c.json({ received: true });
    }

    const producer = getProducer();
    if (!producer) return c.json({ error: "telemetry pipeline not ready" }, 503);

    const channel = ev.channel ?? "unknown";
    const threadTs = ev.thread_ts ?? ev.ts ?? new Date().toISOString();
    const sessionId = `slack:${channel}:${threadTs}`;

    await producer.publish(
      Topics.TELEMETRY_LOGS_RAW,
      {
        type: "slack_thread",
        sessionId,
        timestamp: new Date().toISOString(),
        channel,
        threadTs,
        messages: ev.text ? [ev.text] : [],
        participantCount: 1,
        reactionScore: 0,
      },
      { key: sessionId },
    );

    return c.json({ received: true });
  });

  return router;
}

function verifySlackSignature(
  body: Buffer,
  secret: string,
  timestamp: string,
  header: string,
): boolean {
  // Reject requests older than 5 minutes to prevent replay attacks.
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (age > 300) return false;

  const baseString = `v0:${timestamp}:${body.toString("utf8")}`;
  const expected = "v0=" + createHmac("sha256", secret).update(baseString).digest("hex");
  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(header, "utf8");
  if (expectedBuf.length !== actualBuf.length) return false;
  return timingSafeEqual(expectedBuf, actualBuf);
}
