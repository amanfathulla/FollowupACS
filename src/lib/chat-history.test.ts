import { test } from "node:test";
import { strictEqual, deepStrictEqual, match } from "node:assert";
import { exportHistoryText, historyDay, historyPage, literalSearchPattern, mergeHistory } from "./chat-history";

const message = (id: string, created_at = "2026-12-18T18:41:00Z") => ({
  id, created_at, direction: "inbound", content: "Salam", message_type: "text",
});

test("history keeps 50 newest rows and exposes a cursor for older history", () => {
  const rows = Array.from({ length: 51 }, (_, n) => message(String(51 - n).padStart(3, "0")));
  const page = historyPage(rows);
  strictEqual(page.messages.length, 50);
  strictEqual(page.messages[0]?.id, "002");
  strictEqual(page.messages.at(-1)?.id, "051");
  strictEqual(page.nextCursor?.id, "002");
  strictEqual(page.hasMore, true);
});
test("history pagination ends when no extra record exists", () => {
  strictEqual(historyPage([message("1")]).nextCursor, null);
  strictEqual(historyPage([]).hasMore, false);
});
test("history merges repeated pages without losing same-timestamp messages", () => {
  const rows = mergeHistory([{ messages: [message("b"), message("c")] }, { messages: [message("a"), message("b")] }]);
  deepStrictEqual(rows.map((row) => row.id), ["a", "b", "c"]);
});
test("history groups by the Malaysia date rather than UTC", () => {
  strictEqual(historyDay("2026-12-18T18:41:00Z"), "19 Disember 2026");
});
test("history exports both directions with the Malaysia time", () => {
  const text = exportHistoryText({ name: "Ali", phone: "60123456789" }, [message("a"), { ...message("b"), direction: "outbound", content: "Baik" }]);
  match(text, /Ali: Salam/);
  match(text, /Anda: Baik/);
  match(text, /19 Disember 2026 02:41/);
});
test("history search treats wildcards as literal characters", () => {
  strictEqual(literalSearchPattern("  50%_  "), "%50\\%\\_%");
});
