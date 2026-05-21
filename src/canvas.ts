import { config, requireCanvasConfig } from "./config";
import type { IncomingTask, SyncResult } from "./models";

type CanvasTodo = {
  type?: string;
  assignment?: {
    id?: number;
    name?: string;
    due_at?: string | null;
    html_url?: string;
    course_id?: number;
  };
  course_id?: number;
  html_url?: string;
};

type CanvasUpcomingEvent = {
  id?: number | string;
  title?: string;
  start_at?: string | null;
  end_at?: string | null;
  html_url?: string;
  context_name?: string;
  assignment?: {
    id?: number;
    name?: string;
    due_at?: string | null;
    html_url?: string;
  };
};

async function canvasGet<T>(path: string): Promise<T> {
  if (!config.canvas.baseUrl || !config.canvas.accessToken) {
    throw new Error("Canvas config missing");
  }

  const url = new URL(path, config.canvas.baseUrl);
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${config.canvas.accessToken}`
    }
  });

  if (!response.ok) {
    throw new Error(`Canvas API ${response.status}: ${await response.text()}`);
  }

  return response.json() as Promise<T>;
}

function fromTodo(item: CanvasTodo): IncomingTask | undefined {
  const assignment = item.assignment;
  if (!assignment?.id || !assignment.name) return undefined;

  return {
    source: "canvas",
    sourceId: `todo:${assignment.id}`,
    title: assignment.name,
    course: assignment.course_id ? `Course ${assignment.course_id}` : undefined,
    dueAt: assignment.due_at ?? undefined,
    url: assignment.html_url ?? item.html_url
  };
}

function fromUpcoming(item: CanvasUpcomingEvent): IncomingTask | undefined {
  const assignment = item.assignment;
  const id = assignment?.id ?? item.id;
  const title = assignment?.name ?? item.title;
  if (!id || !title) return undefined;

  return {
    source: "canvas",
    sourceId: `upcoming:${id}`,
    title,
    course: item.context_name,
    dueAt: assignment?.due_at ?? item.end_at ?? item.start_at ?? undefined,
    url: assignment?.html_url ?? item.html_url
  };
}

export async function fetchCanvasTasks(): Promise<{ tasks: IncomingTask[]; result: SyncResult }> {
  if (!requireCanvasConfig()) {
    return { tasks: [], result: { source: "canvas", fetched: 0, upserted: 0, skipped: true } };
  }

  const [todos, upcoming] = await Promise.all([
    canvasGet<CanvasTodo[]>("/api/v1/users/self/todo"),
    canvasGet<CanvasUpcomingEvent[]>("/api/v1/users/self/upcoming_events")
  ]);

  const tasks = [...todos.map(fromTodo), ...upcoming.map(fromUpcoming)].filter((task): task is IncomingTask => Boolean(task));
  return {
    tasks,
    result: {
      source: "canvas",
      fetched: todos.length + upcoming.length,
      upserted: 0
    }
  };
}
