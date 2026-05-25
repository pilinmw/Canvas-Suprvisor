import nodemailer from "nodemailer";
import { config, requireSmtpConfig, requireWebhookConfig } from "./config";
import type { NotificationEvent, NotificationEventType, NotificationResult, Task } from "./models";
import { getNotificationKeys, markNotificationsSent, readStore } from "./store";

const oneHour = 60 * 60 * 1000;

function formatDue(dueAt?: string) {
  if (!dueAt) return "No deadline";
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(dueAt));
}

function eventKey(task: Task, eventType: NotificationEventType, suffix?: string) {
  return [task.id, eventType, suffix].filter(Boolean).join(":");
}

function createEvent(task: Task, eventType: NotificationEventType, key: string, remainingHours?: number): NotificationEvent {
  const dueText = formatDue(task.dueAt);
  const sourceText = task.course ? `${task.source} / ${task.course}` : task.source;

  if (eventType === "new-task") {
    return {
      key,
      task,
      eventType,
      title: `New task: ${task.title}`,
      message: `${sourceText}\nDeadline: ${dueText}`,
      dueAt: task.dueAt
    };
  }

  if (eventType === "overdue") {
    return {
      key,
      task,
      eventType,
      title: `Overdue: ${task.title}`,
      message: `${sourceText}\nDeadline was ${dueText}`,
      dueAt: task.dueAt
    };
  }

  return {
    key,
    task,
    eventType,
    title: `Due soon: ${task.title}`,
    message: `${sourceText}\nDeadline: ${dueText}\nRemaining: ${Math.max(0, Math.round(remainingHours ?? 0))}h`,
    dueAt: task.dueAt,
    remainingHours
  };
}

export async function collectNotificationEvents(now = new Date()) {
  const store = await readStore();
  const sentKeys = await getNotificationKeys();
  const events: NotificationEvent[] = [];

  for (const task of store.tasks) {
    if (task.status !== "open") continue;

    if (config.notifications.notifyNewTasks) {
      const key = eventKey(task, "new-task");
      if (!sentKeys.has(key)) {
        events.push(createEvent(task, "new-task", key));
      }
    }

    if (!task.dueAt) continue;
    const dueTime = new Date(task.dueAt).getTime();
    if (Number.isNaN(dueTime)) continue;

    const remainingHours = (dueTime - now.getTime()) / oneHour;
    if (remainingHours < 0) {
      const key = eventKey(task, "overdue");
      if (config.notifications.notifyOverdue && !sentKeys.has(key)) {
        events.push(createEvent(task, "overdue", key));
      }
      continue;
    }

    for (const threshold of config.notifications.reminderThresholdHours) {
      if (remainingHours <= threshold) {
        const key = eventKey(task, "due-soon", `${threshold}h`);
        if (!sentKeys.has(key)) {
          events.push(createEvent(task, "due-soon", key, remainingHours));
        }
      }
    }
  }

  return events;
}

async function sendEmail(events: NotificationEvent[]): Promise<NotificationResult> {
  if (!requireSmtpConfig()) {
    return { channel: "email", attempted: 0, sent: 0, skipped: true };
  }

  const transporter = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth: config.smtp.user && config.smtp.password ? { user: config.smtp.user, pass: config.smtp.password } : undefined
  });

  const subject = events.length === 1 ? events[0].title : `Canvas Supervisor: ${events.length} updates`;
  const text = events
    .map((event) => {
      const link = event.task.url ?? config.notifications.appUrl;
      return `${event.title}\n${event.message}\nOpen: ${link}`;
    })
    .join("\n\n---\n\n");

  await transporter.sendMail({
    from: config.smtp.from,
    to: config.smtp.to,
    subject,
    text
  });

  return { channel: "email", attempted: events.length, sent: events.length };
}

async function sendWebhooks(events: NotificationEvent[]): Promise<NotificationResult> {
  if (!requireWebhookConfig()) {
    return { channel: "webhook", attempted: 0, sent: 0, skipped: true };
  }

  let sent = 0;
  for (const url of config.webhooks.urls) {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(config.webhooks.secret ? { "X-Canvas-Supervisor-Secret": config.webhooks.secret } : {})
      },
      body: JSON.stringify({
        app: "canvas-supervisor",
        sentAt: new Date().toISOString(),
        events: events.map((event) => ({
          key: event.key,
          eventType: event.eventType,
          title: event.title,
          message: event.message,
          dueAt: event.dueAt,
          remainingHours: event.remainingHours,
          task: event.task
        }))
      })
    });

    if (!response.ok) {
      throw new Error(`Webhook ${url} returned ${response.status}`);
    }
    sent += events.length;
  }

  return { channel: "webhook", attempted: events.length * config.webhooks.urls.length, sent };
}

export async function runNotifications(): Promise<NotificationResult[]> {
  if (!config.notifications.enabled) {
    return [{ channel: "notifications", attempted: 0, sent: 0, skipped: true }];
  }

  const events = await collectNotificationEvents();
  if (events.length === 0) {
    return [{ channel: "notifications", attempted: 0, sent: 0, skipped: true }];
  }

  const jobs = [sendEmail(events), sendWebhooks(events)];
  const settled = await Promise.allSettled(jobs);
  const results: NotificationResult[] = [];
  const sentRecords: Array<{ key: string; taskId: string; eventType: NotificationEventType; channel: string }> = [];

  for (const item of settled) {
    if (item.status === "rejected") {
      results.push({
        channel: "notifications",
        attempted: events.length,
        sent: 0,
        error: item.reason instanceof Error ? item.reason.message : "Unknown notification error"
      });
      continue;
    }

    results.push(item.value);
    if (!item.value.skipped && item.value.sent > 0) {
      for (const event of events) {
        sentRecords.push({
          key: event.key,
          taskId: event.task.id,
          eventType: event.eventType,
          channel: item.value.channel
        });
      }
    }
  }

  await markNotificationsSent(sentRecords);
  return results;
}
