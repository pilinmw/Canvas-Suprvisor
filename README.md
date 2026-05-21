# Canvas Supervisor

Canvas Supervisor is a small reminder hub for Canvas LMS and email deadlines. It syncs Canvas tasks and email messages on a schedule, normalizes them into one task list, sorts by deadline priority, and exposes a mobile-friendly PWA plus an `.ics` calendar feed for Apple Calendar, Google Calendar, Outlook, and phone calendar apps.

## What it does

- Syncs Canvas LMS upcoming events and todos.
- Syncs email through IMAP and extracts likely deadlines from message text.
- Refreshes automatically using a cron schedule.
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

## API

- `GET /api/tasks` returns all tasks sorted by priority.
- `POST /api/sync` runs Canvas and email sync immediately.
- `PATCH /api/tasks/:id` updates `status` or `reminderAt`.
- `GET /calendar.ics` returns an iCalendar feed.

## Priority rules

Open tasks are sorted ahead of completed tasks. Among open tasks, overdue items come first, then tasks due soon, then tasks without deadlines. The priority score is recalculated from the current time and each deadline.
