import express from "express";
import cron from "node-cron";
import { resolve } from "node:path";
import { config } from "./config";
import { buildCalendar } from "./calendar";
import { runSync } from "./sync";
import { readStore, updateTask } from "./store";

const app = express();
const webDist = resolve("dist/web");

app.use(express.json());

app.get("/api/health", async (_req, res, next) => {
  try {
    const store = await readStore();
    res.json({
      ok: true,
      lastSyncAt: store.lastSyncAt,
      nextRefreshCron: config.refreshCron
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/tasks", async (_req, res, next) => {
  try {
    const store = await readStore();
    res.json(store.tasks);
  } catch (error) {
    next(error);
  }
});

app.post("/api/sync", async (_req, res, next) => {
  try {
    const results = await runSync();
    res.json({ ok: true, results });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/tasks/:id", async (req, res, next) => {
  try {
    const updated = await updateTask(req.params.id, {
      status: req.body.status,
      reminderAt: req.body.reminderAt
    });
    if (!updated) {
      res.status(404).json({ error: "Task not found" });
      return;
    }
    res.json(updated);
  } catch (error) {
    next(error);
  }
});

app.get("/calendar.ics", async (_req, res, next) => {
  try {
    const store = await readStore();
    res.type("text/calendar");
    res.send(buildCalendar(store.tasks, config.appBaseUrl));
  } catch (error) {
    next(error);
  }
});

app.use(express.static(webDist));

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const message = error instanceof Error ? error.message : "Unknown error";
  res.status(500).json({ error: message });
});

cron.schedule(config.refreshCron, () => {
  runSync().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Unknown scheduled sync error";
    console.error(`[sync] ${message}`);
  });
});

app.listen(config.port, () => {
  console.log(`Canvas Supervisor API listening on http://localhost:${config.port}`);
  console.log(`Calendar feed: http://localhost:${config.port}/calendar.ics`);
});
