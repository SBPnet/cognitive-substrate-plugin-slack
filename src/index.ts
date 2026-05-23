import type { IngestMapperPlugin } from "@cognitive-substrate/plugin-loader";
import { mapSlackThreadToExperience } from "./mapper.js";
import { createSlackWebhookRouter } from "./webhook.js";

export const plugin: IngestMapperPlugin = {
  kind: "ingest-mapper",
  handles: ["slack_thread"],
  map: mapSlackThreadToExperience,
  createWebhookRouter: createSlackWebhookRouter,
};
