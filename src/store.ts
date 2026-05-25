import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { config } from "./config";
import type { IncomingTask, NotificationEventType, StoreData, Task, TaskStatus } from "./models";
import { calculatePriority, sortTasks } from "./priority";

const dataPath = resolve(config.dataFile);

async function ensureDataFile() {
  await mkdir(dirname(dataPath), { recursive: true });
}

export async function readStore(): Promise<StoreData> {
  await ensureDataFile();
  try {
    const raw = await readFile(dataPath, "utf8");
    const data = JSON.parse(raw) as StoreData;
    return {
      tasks: sortTasks(data.tasks ?? []),
      lastSyncAt: data.lastSyncAt,
      notifications: data.notifications ?? {}
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return { tasks: [], notifications: {} };
    }
    throw error;
  }
}

async function writeStore(data: StoreData) {
  await ensureDataFile();
  await writeFile(dataPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

export async function upsertTasks(incoming: IncomingTask[]) {
  const data = await readStore();
  const now = new Date().toISOString();
  const byKey = new Map(data.tasks.map((task) => [`${task.source}:${task.sourceId}`, task]));
  let upserted = 0;

  for (const item of incoming) {
    const key = `${item.source}:${item.sourceId}`;
    const existing = byKey.get(key);
    const status: TaskStatus = existing?.status ?? "open";
    const priority = calculatePriority(item.dueAt, status);
    const next: Task = {
      id: existing?.id ?? randomUUID(),
      source: item.source,
      sourceId: item.sourceId,
      title: item.title.trim(),
      course: item.course,
      body: item.body?.trim(),
      dueAt: item.dueAt,
      url: item.url,
      status,
      priorityScore: priority.priorityScore,
      priorityLabel: priority.priorityLabel,
      reminderAt: existing?.reminderAt,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now
    };
    byKey.set(key, next);
    upserted += 1;
  }

  const tasks = sortTasks([...byKey.values()]);
  await writeStore({ tasks, lastSyncAt: data.lastSyncAt, notifications: data.notifications ?? {} });
  return upserted;
}

export async function markSynced() {
  const data = await readStore();
  await writeStore({ ...data, lastSyncAt: new Date().toISOString() });
}

export async function getNotificationKeys() {
  const data = await readStore();
  return new Set(Object.keys(data.notifications ?? {}));
}

export async function markNotificationsSent(
  records: Array<{ key: string; taskId: string; eventType: NotificationEventType; channel: string }>
) {
  if (records.length === 0) return;
  const data = await readStore();
  const sentAt = new Date().toISOString();
  const notifications = { ...(data.notifications ?? {}) };

  for (const record of records) {
    notifications[record.key] = {
      key: record.key,
      taskId: record.taskId,
      eventType: record.eventType,
      channel: record.channel,
      sentAt
    };
  }

  await writeStore({ ...data, notifications });
}

export async function updateTask(id: string, patch: Partial<Pick<Task, "status" | "reminderAt">>) {
  const data = await readStore();
  let found = false;
  const tasks = data.tasks.map((task) => {
    if (task.id !== id) return task;
    found = true;
    const next = {
      ...task,
      ...patch,
      updatedAt: new Date().toISOString()
    };
    return { ...next, ...calculatePriority(next.dueAt, next.status) };
  });

  if (!found) return undefined;
  const sorted = sortTasks(tasks);
  await writeStore({ ...data, tasks: sorted });
  return sorted.find((task) => task.id === id);
}
