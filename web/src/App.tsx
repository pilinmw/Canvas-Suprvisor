import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

type TaskStatus = "open" | "done" | "dismissed";
type TaskSource = "canvas" | "email" | "manual";

type Task = {
  id: string;
  source: TaskSource;
  sourceId: string;
  title: string;
  course?: string;
  body?: string;
  dueAt?: string;
  url?: string;
  status: TaskStatus;
  priorityScore: number;
  priorityLabel: "overdue" | "today" | "soon" | "upcoming" | "unscheduled" | "done";
  reminderAt?: string;
  createdAt: string;
  updatedAt: string;
};

type Health = {
  ok: boolean;
  lastSyncAt?: string;
  nextRefreshCron: string;
};

const api = {
  async tasks(): Promise<Task[]> {
    const response = await fetch("/api/tasks");
    if (!response.ok) throw new Error("Failed to load tasks");
    return response.json();
  },
  async health(): Promise<Health> {
    const response = await fetch("/api/health");
    if (!response.ok) throw new Error("Failed to load health");
    return response.json();
  },
  async sync(): Promise<void> {
    const response = await fetch("/api/sync", { method: "POST" });
    if (!response.ok) throw new Error("Sync failed");
  },
  async update(id: string, patch: Partial<Pick<Task, "status" | "reminderAt">>): Promise<void> {
    const response = await fetch(`/api/tasks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch)
    });
    if (!response.ok) throw new Error("Update failed");
  }
};

function formatDue(value?: string) {
  if (!value) return "No deadline";
  const date = new Date(value);
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

function labelText(label: Task["priorityLabel"]) {
  const labels = {
    overdue: "Overdue",
    today: "Today",
    soon: "Soon",
    upcoming: "Upcoming",
    unscheduled: "Unscheduled",
    done: "Done"
  };
  return labels[label];
}

function useNotifications(tasks: Task[]) {
  useEffect(() => {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      for (const task of tasks) {
        if (!task.reminderAt || task.status !== "open") continue;
        const reminderTime = new Date(task.reminderAt).getTime();
        if (Math.abs(reminderTime - now) < 30_000) {
          new Notification(task.title, {
            body: `${labelText(task.priorityLabel)} · ${formatDue(task.dueAt)}`
          });
        }
      }
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [tasks]);
}

function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [health, setHealth] = useState<Health | null>(null);
  const [filter, setFilter] = useState<"open" | "all">("open");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const [taskData, healthData] = await Promise.all([api.tasks(), api.health()]);
    setTasks(taskData);
    setHealth(healthData);
  };

  useEffect(() => {
    load().catch((err: unknown) => setError(err instanceof Error ? err.message : "Load failed"));
    const timer = window.setInterval(() => {
      load().catch(() => undefined);
    }, 60_000);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    return () => window.clearInterval(timer);
  }, []);

  useNotifications(tasks);

  const visibleTasks = useMemo(() => {
    return filter === "open" ? tasks.filter((task) => task.status === "open") : tasks;
  }, [filter, tasks]);

  const stats = useMemo(() => {
    return {
      open: tasks.filter((task) => task.status === "open").length,
      overdue: tasks.filter((task) => task.priorityLabel === "overdue").length,
      today: tasks.filter((task) => task.priorityLabel === "today").length
    };
  }, [tasks]);

  const runSync = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.sync();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setBusy(false);
    }
  };

  const requestNotifications = async () => {
    if ("Notification" in window) {
      await Notification.requestPermission();
    }
  };

  const markDone = async (task: Task) => {
    await api.update(task.id, { status: task.status === "done" ? "open" : "done" });
    await load();
  };

  const remindOneDayBefore = async (task: Task) => {
    if (!task.dueAt) return;
    const reminderAt = new Date(new Date(task.dueAt).getTime() - 24 * 60 * 60 * 1000).toISOString();
    await api.update(task.id, { reminderAt });
    await load();
  };

  return (
    <main className="app-shell">
      <section className="topbar">
        <div>
          <p className="eyebrow">Canvas + Email</p>
          <h1>Supervisor</h1>
        </div>
        <button className="primary" onClick={runSync} disabled={busy}>
          {busy ? "Syncing" : "Refresh"}
        </button>
      </section>

      <section className="status-row" aria-label="Overview">
        <div>
          <span>{stats.open}</span>
          <p>Open</p>
        </div>
        <div>
          <span>{stats.overdue}</span>
          <p>Overdue</p>
        </div>
        <div>
          <span>{stats.today}</span>
          <p>Today</p>
        </div>
      </section>

      <section className="controls">
        <div className="segmented">
          <button className={filter === "open" ? "active" : ""} onClick={() => setFilter("open")}>
            Open
          </button>
          <button className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}>
            All
          </button>
        </div>
        <a className="secondary" href="/calendar.ics">Calendar feed</a>
        <button className="secondary" onClick={requestNotifications}>Notifications</button>
      </section>

      {error ? <p className="error">{error}</p> : null}

      <section className="sync-note">
        <span>Last sync: {health?.lastSyncAt ? formatDue(health.lastSyncAt) : "Never"}</span>
        <span>Schedule: {health?.nextRefreshCron ?? "Loading"}</span>
      </section>

      <section className="task-list">
        {visibleTasks.map((task) => (
          <article key={task.id} className={`task-card ${task.priorityLabel}`}>
            <div className="task-main">
              <div className="task-heading">
                <span className="badge">{labelText(task.priorityLabel)}</span>
                <span className="source">{task.source}</span>
              </div>
              <h2>{task.title}</h2>
              <p className="meta">
                {task.course ? `${task.course} · ` : ""}
                {formatDue(task.dueAt)}
              </p>
              {task.body ? <p className="body">{task.body}</p> : null}
            </div>
            <div className="task-actions">
              {task.url ? <a className="icon-button" href={task.url} target="_blank" rel="noreferrer">Open</a> : null}
              <button className="icon-button" onClick={() => remindOneDayBefore(task)} disabled={!task.dueAt}>
                Remind
              </button>
              <button className="icon-button" onClick={() => markDone(task)}>
                {task.status === "done" ? "Reopen" : "Done"}
              </button>
            </div>
          </article>
        ))}
        {visibleTasks.length === 0 ? <p className="empty">No open items.</p> : null}
      </section>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
