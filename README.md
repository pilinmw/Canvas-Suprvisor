# Canvas Supervisor

Canvas Supervisor is a small reminder hub for Canvas LMS and email deadlines. It syncs Canvas tasks and email messages on a schedule, normalizes them into one task list, sorts by deadline priority, and exposes a mobile-friendly PWA plus an `.ics` calendar feed for Apple Calendar, Google Calendar, Outlook, and phone calendar apps.

## What it does

- Syncs Canvas LMS upcoming events and todos.
- Syncs email through IMAP and extracts likely deadlines from message text.
- Refreshes automatically using a cron schedule.
- Sends notifications through SMTP email or generic webhooks.
- Shows a mobile-friendly task dashboard with priority, source, deadline, and status.
- Exposes `GET /calendar.ics` so phone calendar apps can subscribe.
- Lets you trigger a manual sync from the app.

## Quick start

```bash
npm install
cp .env.example .env
npm run dev
```

Open:

- Web app: <http://localhost:5173>
- API health: <http://localhost:8787/api/health>
- Calendar feed: <http://localhost:8787/calendar.ics>

For phone testing on the same Wi-Fi, use your Mac's LAN IP instead of `localhost`, for example `http://192.168.1.20:5173`.

## Configuration

Edit `.env`.

Canvas:

```bash
CANVAS_ENABLED=true
CANVAS_BASE_URL=https://your-school.instructure.com
CANVAS_ACCESS_TOKEN=your-token
```

Email:

```bash
EMAIL_ENABLED=true
IMAP_HOST=imap.gmail.com
IMAP_PORT=993
IMAP_SECURE=true
IMAP_USER=you@example.com
IMAP_PASSWORD=your-app-password
```

Google, Outlook, and many school mailboxes require an app password or OAuth-based IMAP setup. This starter uses IMAP credentials because it is simpler to run locally.

## Phone calendar integration

Subscribe to:

```text
http://YOUR-MAC-IP:8787/calendar.ics
```

Apple Calendar: Calendar app -> Calendars -> Add Calendar -> Add Subscription Calendar.

Google Calendar: Other calendars -> From URL.

Outlook: Add calendar -> Subscribe from web.

## Notifications

Notifications run after every scheduled or manual sync. Sent notification keys are stored in `data/tasks.json`, so the same reminder is not sent repeatedly.

Enable the notification engine:

```bash
NOTIFICATIONS_ENABLED=true
NOTIFY_NEW_TASKS=true
NOTIFY_OVERDUE=true
REMINDER_THRESHOLD_HOURS=24,6,1
NOTIFICATION_APP_URL=http://localhost:5173
```

Email provider:

```bash
SMTP_ENABLED=true
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=you@example.com
SMTP_PASSWORD=your-app-password
SMTP_FROM="Canvas Supervisor <you@example.com>"
SMTP_TO=you@example.com
```

Webhook provider:

```bash
WEBHOOK_ENABLED=true
WEBHOOK_URLS=https://example.com/webhook/canvas-supervisor
WEBHOOK_SECRET=shared-secret
```

The webhook payload contains an `events` array with the event type, title, message, deadline, remaining hours, and full task object. This is the integration point for n8n, Zapier, Make, Enterprise WeChat bots, ServerChan, PushPlus, or a dedicated Instagram/WeChat bridge.

## API

- `GET /api/tasks` returns all tasks sorted by priority.
- `POST /api/sync` runs Canvas and email sync immediately.
- `PATCH /api/tasks/:id` updates `status` or `reminderAt`.
- `GET /calendar.ics` returns an iCalendar feed.

## Priority rules

Open tasks are sorted ahead of completed tasks. Among open tasks, overdue items come first, then tasks due soon, then tasks without deadlines. The priority score is recalculated from the current time and each deadline.
