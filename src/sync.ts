import { fetchCanvasTasks } from "./canvas";
import { fetchEmailTasks } from "./email";
import type { SyncResult } from "./models";
import { runNotifications } from "./notifications";
import { markSynced, upsertTasks } from "./store";

export async function runSync(): Promise<{ sync: SyncResult[]; notifications: Awaited<ReturnType<typeof runNotifications>> }> {
  const jobs = [fetchCanvasTasks(), fetchEmailTasks()];
  const settled = await Promise.allSettled(jobs);
  const results: SyncResult[] = [];

  for (const item of settled) {
    if (item.status === "rejected") {
      results.push({
        source: "manual",
        fetched: 0,
        upserted: 0,
        error: item.reason instanceof Error ? item.reason.message : "Unknown sync error"
      });
      continue;
    }

    const upserted = await upsertTasks(item.value.tasks);
    results.push({ ...item.value.result, upserted });
  }

  await markSynced();
  const notifications = await runNotifications();
  return { sync: results, notifications };
}
