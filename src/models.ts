export type TaskSource = "canvas" | "email" | "manual";
export type TaskStatus = "open" | "done" | "dismissed";
export type PriorityLabel = "overdue" | "today" | "soon" | "upcoming" | "unscheduled" | "done";

export type Task = {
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
  priorityLabel: PriorityLabel;
  reminderAt?: string;
  createdAt: string;
  updatedAt: string;
};

export type IncomingTask = {
  source: TaskSource;
  sourceId: string;
  title: string;
  course?: string;
  body?: string;
  dueAt?: string;
  url?: string;
};

export type StoreData = {
  tasks: Task[];
  lastSyncAt?: string;
  notifications?: Record<string, NotificationRecord>;
};

export type SyncResult = {
  source: TaskSource;
  fetched: number;
  upserted: number;
  skipped?: boolean;
  error?: string;
};

export type NotificationEventType = "new-task" | "due-soon" | "overdue";

export type NotificationRecord = {
  key: string;
  taskId: string;
  eventType: NotificationEventType;
  channel: string;
  sentAt: string;
};

export type NotificationEvent = {
  key: string;
  task: Task;
  eventType: NotificationEventType;
  title: string;
  message: string;
  dueAt?: string;
  remainingHours?: number;
};

export type NotificationResult = {
  channel: string;
  attempted: number;
  sent: number;
  skipped?: boolean;
  error?: string;
};
