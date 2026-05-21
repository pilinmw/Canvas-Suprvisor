import type { PriorityLabel, Task, TaskStatus } from "./models";

const oneHour = 60 * 60 * 1000;
const oneDay = 24 * oneHour;

export function calculatePriority(
  dueAt: string | undefined,
  status: TaskStatus,
  now = new Date()
): { priorityScore: number; priorityLabel: PriorityLabel } {
  if (status !== "open") {
    return { priorityScore: -1000, priorityLabel: "done" satisfies PriorityLabel };
  }

  if (!dueAt) {
    return { priorityScore: 0, priorityLabel: "unscheduled" satisfies PriorityLabel };
  }

  const dueTime = new Date(dueAt).getTime();
  if (Number.isNaN(dueTime)) {
    return { priorityScore: 0, priorityLabel: "unscheduled" satisfies PriorityLabel };
  }

  const diff = dueTime - now.getTime();
  if (diff < 0) {
    return { priorityScore: 10000 + Math.min(Math.abs(diff) / oneHour, 1000), priorityLabel: "overdue" satisfies PriorityLabel };
  }

  if (diff <= oneDay) {
    return { priorityScore: 9000 - diff / oneHour, priorityLabel: "today" satisfies PriorityLabel };
  }

  if (diff <= 3 * oneDay) {
    return { priorityScore: 7000 - diff / oneHour, priorityLabel: "soon" satisfies PriorityLabel };
  }

  return { priorityScore: 4000 - diff / oneDay, priorityLabel: "upcoming" satisfies PriorityLabel };
}

export function sortTasks(tasks: Task[]) {
  return [...tasks]
    .map((task) => ({ ...task, ...calculatePriority(task.dueAt, task.status) }))
    .sort((a, b) => {
      if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
      const aDue = a.dueAt ? new Date(a.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
      const bDue = b.dueAt ? new Date(b.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
      return aDue - bDue;
    });
}
