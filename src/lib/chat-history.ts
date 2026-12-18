export const HISTORY_PAGE_SIZE = 50;

export type HistoryCursor = { createdAt: string; id: string };
export type HistoryMessage = {
  id: string;
  created_at: string;
  direction: string;
  content: string | null;
  message_type: string;
  media_url?: string | null;
};

// Input rows are newest first, with ID breaking equal timestamp ties.
export function historyPage<T extends HistoryMessage>(rows: T[]) {
  const selected = rows.slice(0, HISTORY_PAGE_SIZE);
  const oldest = selected.at(-1);
  return {
    messages: selected.reverse(),
    hasMore: rows.length > HISTORY_PAGE_SIZE,
    nextCursor: rows.length > HISTORY_PAGE_SIZE && oldest
      ? { createdAt: oldest.created_at, id: oldest.id }
      : null,
  };
}

export function mergeHistory<T extends HistoryMessage>(pages: { messages: T[] }[]): T[] {
  const unique = new Map<string, T>();
  for (const page of pages) for (const message of page.messages) unique.set(message.id, message);
  return [...unique.values()].sort((a, b) =>
    a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  );
}

export function historyDay(timestamp: string) {
  return new Intl.DateTimeFormat("ms-MY", {
    timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "long", year: "numeric",
  }).format(new Date(timestamp));
}

export function historyTime(timestamp: string) {
  return new Intl.DateTimeFormat("ms-MY", {
    timeZone: "Asia/Kuala_Lumpur", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(timestamp));
}

export function exportHistoryText(contact: { name: string; phone: string }, messages: HistoryMessage[]) {
  return [
    `ACS CRM — ${contact.name} (${contact.phone})`,
    "Zon masa: Asia/Kuala_Lumpur",
    ...messages.map((message) => {
      const who = message.direction === "outbound" ? "Anda" : contact.name;
      const content = message.content ?? `[${message.message_type}]`;
      return `[${historyDay(message.created_at)} ${historyTime(message.created_at)}] ${who}: ${content}${message.media_url ? `\nMedia: ${message.media_url}` : ""}`;
    }),
  ].join("\n");
}

export function literalSearchPattern(search: string) {
  return `%${search.trim().replace(/[\\%_]/g, "\\$&")}%`;
}