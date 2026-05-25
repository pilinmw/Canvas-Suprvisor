import "dotenv/config";
import { z } from "zod";

const booleanString = z
  .string()
  .optional()
  .transform((value) => value === "true");

const csvString = z
  .string()
  .optional()
  .transform((value) =>
    value
      ? value
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
      : []
  );

const numberCsvString = z
  .string()
  .optional()
  .transform((value) =>
    value
      ? value
          .split(",")
          .map((item) => Number(item.trim()))
          .filter((item) => Number.isFinite(item) && item > 0)
      : [24, 6, 1]
  );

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
  }),
  notifications: z.object({
    enabled: booleanString.default(false),
    notifyNewTasks: booleanString.default(true),
    notifyOverdue: booleanString.default(true),
    reminderThresholdHours: numberCsvString.default([24, 6, 1]),
    appUrl: z.string().url().default("http://localhost:5173")
  }),
  smtp: z.object({
    enabled: booleanString.default(false),
    host: z.string().optional(),
    port: z.coerce.number().default(587),
    secure: booleanString.default(false),
    user: z.string().optional(),
    password: z.string().optional(),
    from: z.string().optional(),
    to: csvString.default([])
  }),
  webhooks: z.object({
    enabled: booleanString.default(false),
    urls: csvString.default([]),
    secret: z.string().optional()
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
  },
  notifications: {
    enabled: process.env.NOTIFICATIONS_ENABLED,
    notifyNewTasks: process.env.NOTIFY_NEW_TASKS,
    notifyOverdue: process.env.NOTIFY_OVERDUE,
    reminderThresholdHours: process.env.REMINDER_THRESHOLD_HOURS,
    appUrl: process.env.NOTIFICATION_APP_URL
  },
  smtp: {
    enabled: process.env.SMTP_ENABLED,
    host: process.env.SMTP_HOST,
    port: process.env.SMTP_PORT,
    secure: process.env.SMTP_SECURE,
    user: process.env.SMTP_USER,
    password: process.env.SMTP_PASSWORD,
    from: process.env.SMTP_FROM,
    to: process.env.SMTP_TO
  },
  webhooks: {
    enabled: process.env.WEBHOOK_ENABLED,
    urls: process.env.WEBHOOK_URLS,
    secret: process.env.WEBHOOK_SECRET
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

export function requireSmtpConfig() {
  if (!config.smtp.enabled) return false;
  if (!config.smtp.host || !config.smtp.from || config.smtp.to.length === 0) {
    throw new Error("SMTP notifications are enabled but SMTP_HOST, SMTP_FROM, or SMTP_TO is missing");
  }
  return true;
}

export function requireWebhookConfig() {
  if (!config.webhooks.enabled) return false;
  if (config.webhooks.urls.length === 0) {
    throw new Error("Webhook notifications are enabled but WEBHOOK_URLS is missing");
  }
  return true;
}
