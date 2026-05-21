import { ImapFlow } from "imapflow";
import { simpleParser, type ParsedMail } from "mailparser";
import * as chrono from "chrono-node";
import { config, requireEmailConfig } from "./config";
import type { IncomingTask, SyncResult } from "./models";

function textPreview(text: string | undefined) {
  if (!text) return undefined;
  return text.replace(/\s+/g, " ").trim().slice(0, 280);
}

function extractDeadline(text: string, receivedAt?: Date) {
  const clean = text.replace(/\s+/g, " ").slice(0, 6000);
  const keywordMatch = clean.match(/(?:due|deadline|submit|submission|ddl).{0,160}/i);
  const searchText = keywordMatch?.[0] ?? clean;
  const parsed = chrono.parseDate(searchText, receivedAt ?? new Date(), { forwardDate: true });
  return parsed?.toISOString();
}

export async function fetchEmailTasks(): Promise<{ tasks: IncomingTask[]; result: SyncResult }> {
  if (!requireEmailConfig()) {
    return { tasks: [], result: { source: "email", fetched: 0, upserted: 0, skipped: true } };
  }

  const client = new ImapFlow({
    host: config.email.host!,
    port: config.email.port,
    secure: config.email.secure,
    auth: {
      user: config.email.user!,
      pass: config.email.password!
    },
    logger: false
  });

  const tasks: IncomingTask[] = [];
  let fetched = 0;

  await client.connect();
  try {
    const lock = await client.getMailboxLock("INBOX");
    try {
      const since = new Date(Date.now() - config.email.lookbackDays * 24 * 60 * 60 * 1000);
      const searchQuery = config.email.onlyUnseen ? { since, seen: false } : { since };
      const messages = await client.search(searchQuery);
      if (!messages) {
        return {
          tasks,
          result: {
            source: "email",
            fetched,
            upserted: 0
          }
        };
      }

      for await (const message of client.fetch(messages, { uid: true, envelope: true, source: true })) {
        fetched += 1;
        if (!message.source) continue;
        const parsed = (await simpleParser(message.source)) as ParsedMail;
        const subject = parsed.subject?.trim();
        if (!subject) continue;

        const htmlText = typeof parsed.html === "string" ? parsed.html.replace(/<[^>]*>/g, " ") : undefined;
        const bodyText = parsed.text ?? htmlText;
        const dueAt = extractDeadline(`${subject}\n${bodyText ?? ""}`, parsed.date ?? undefined);
        const from = parsed.from?.text;
        const messageId = parsed.messageId ?? `${message.uid}:${subject}`;

        tasks.push({
          source: "email",
          sourceId: messageId,
          title: subject,
          course: from,
          body: textPreview(bodyText),
          dueAt,
          url: undefined
        });
      }
    } finally {
      lock.release();
    }
  } finally {
    await client.logout();
  }

  return {
    tasks,
    result: {
      source: "email",
      fetched,
      upserted: 0
    }
  };
}
