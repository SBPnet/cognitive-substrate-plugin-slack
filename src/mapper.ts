import { randomUUID } from "node:crypto";
import type { ExperienceEvent } from "@cognitive-substrate/core-types";
import { isSlackThreadEvent } from "./types.js";

function computeImportance(reactionScore: number, participantCount: number): number {
  // reactions are a stronger engagement signal than participant count
  const reactionWeight = Math.min(reactionScore / 20, 0.6);
  const participantWeight = Math.min(participantCount / 10, 0.4);
  return Math.min(reactionWeight + participantWeight, 1.0);
}

export function mapSlackThreadToExperience(ev: unknown): ExperienceEvent | null {
  if (!isSlackThreadEvent(ev)) return null;

  const text = ev.messages.join(" ").slice(0, 1000);
  const importance = computeImportance(ev.reactionScore, ev.participantCount);

  const tags: string[] = [
    "source:slack",
    `channel:${ev.channel}`,
  ];
  if (ev.sentiment !== undefined) {
    tags.push(ev.sentiment >= 0.2 ? "sentiment:positive" : ev.sentiment <= -0.2 ? "sentiment:negative" : "sentiment:neutral");
  }

  return {
    eventId: randomUUID(),
    timestamp: ev.timestamp,
    type: "environmental_observation",
    context: {
      sessionId: ev.sessionId,
      agentId: "plugin-slack",
      traceId: randomUUID(),
    },
    input: {
      text,
      embedding: [],
      structured: {
        channel: ev.channel,
        threadTs: ev.threadTs,
        participantCount: ev.participantCount,
        reactionScore: ev.reactionScore,
        sentiment: ev.sentiment,
      },
    },
    importanceScore: importance,
    tags,
  };
}
