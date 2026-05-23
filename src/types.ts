/** Raw Slack thread event published to telemetry.logs.raw by the slack-collector. */
export interface SlackThreadEvent {
  type: "slack_thread";
  sessionId: string;
  timestamp: string;
  channel: string;
  threadTs: string;
  /** Concatenated message text from all thread replies. */
  messages: string[];
  participantCount: number;
  reactionScore: number;
  sentiment?: number;
}

export function isSlackThreadEvent(ev: unknown): ev is SlackThreadEvent {
  if (typeof ev !== "object" || ev === null) return false;
  const e = ev as Record<string, unknown>;
  return (
    e["type"] === "slack_thread" &&
    typeof e["sessionId"] === "string" &&
    typeof e["channel"] === "string" &&
    typeof e["threadTs"] === "string" &&
    Array.isArray(e["messages"])
  );
}
