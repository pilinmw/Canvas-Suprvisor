import "dotenv/config";
import { z } from "zod";

const booleanString = z
  .string()
  .optional()
  .transform((value) => value === "true");

const configSchema = z.object({
  port: z.coerce.number().default(8787),
  appBaseUrl: z.string().url().default("http://localhost:8787"),
  dataFile: z.string().default("./data/tasks.json"),
  refreshCron: z.string().default("*/15 * * * *"),
  canvas: z.object({
    enabled: booleanString.default(false),
    baseUrl: z.string().optional(),
    accessToken: z.string().optional()
  }),
  email: z.object({
    enabled: booleanString.default(false),
    host: z.string().optional(),
    port: z.coerce.number().default(993),
    secure: booleanString.default(true),
    user: z.string().optional(),
    password: z.string().optional(),
    lookbackDays: z.coerce.number().default(21),
    onlyUnseen: booleanString.default(false)
  })
});

export const config = configSchema.parse({
  port: process.env.PORT,
  appBaseUrl: process.env.APP_BASE_URL,
  dataFile: process.env.DATA_FILE,
  refreshCron: process.env.REFRESH_CRON,
  canvas: {
    enabled: process.env.CANVAS_ENABLED,
    baseUrl: process.env.CANVAS_BASE_URL,
    accessToken: process.env.CANVAS_ACCESS_TOKEN
  },
  email: {
    enabled: process.env.EMAIL_ENABLED,
    host: process.env.IMAP_HOST,
    port: process.env.IMAP_PORT,
    secure: process.env.IMAP_SECURE,
    user: process.env.IMAP_USER,
    password: process.env.IMAP_PASSWORD,
    lookbackDays: process.env.EMAIL_LOOKBACK_DAYS,
    onlyUnseen: process.env.EMAIL_ONLY_UNSEEN
  }
});

export function requireCanvasConfig() {
  if (!config.canvas.enabled) return false;
  if (!config.canvas.baseUrl || !config.canvas.accessToken) {
    throw new Error("Canvas sync is enabled but CANVAS_BASE_URL or CANVAS_ACCESS_TOKEN is missing");
  }
  return true;
}

export function requireEmailConfig() {
  if (!config.email.enabled) return false;
  if (!config.email.host || !config.email.user || !config.email.password) {
    throw new Error("Email sync is enabled but IMAP_HOST, IMAP_USER, or IMAP_PASSWORD is missing");
  }
  return true;
}
