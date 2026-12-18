import { createFileRoute } from "@tanstack/react-router";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Send, User, Filter, Search, ArrowLeft, Download, Loader2, MessageSquare, RefreshCw } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { listConversations, listLeadMessages, sendManualReply, listSendersLite } from "@/lib/whatsapp.functions";
import { exportHistoryText, historyDay, historyTime, mergeHistory, type HistoryCursor, type HistoryMessage } from "@/lib/chat-history";
import { HistoryBubble } from "@/components/whatsapp/history-bubble";

export const Route = createFileRoute("/_authenticated/livechat")({
  component: LiveChatPage,
  head: () => ({ meta: [
    { title: "Live Chat & Sejarah Mesej | ACS CRM" },
    { name: "description", content: "Cari perbualan, semak sejarah WhatsApp dan eksport rekod mesej ACS CRM." },
    { property: "og:title", content: "Live Chat & Sejarah Mesej | ACS CRM" },
    { property: "og:description", content: "Cari perbualan, semak sejarah WhatsApp dan eksport rekod mesej ACS CRM." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
});

function LiveChatPage() {
  const qc = useQueryClient();
  const convFn = useServerFn(listConversations);
  const msgFn = useServerFn(listLeadMessages);
  const replyFn = useServerFn(sendManualReply);
  const sendersFn = useServerFn(listSendersLite);
  const [senderFilter, setSenderFilter] = useState("all");
  const [conversationSearch, setConversationSearch] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [messageSearch, setMessageSearch] = useState("");
  const [search, setSearch] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [exporting, setExporting] = useState(false);
  const selectedLeadRef = useRef<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const scrollAnchor = useRef<{ height: number; top: number } | null>(null);
  const previousLatest = useRef("");
  useEffect(() => { selectedLeadRef.current = selectedLeadId; }, [selectedLeadId]);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(messageSearch.trim()), 350);
    return () => clearTimeout(timer);
  }, [messageSearch]);
  const senders = useQuery({ queryKey: ["senders-lite"], queryFn: () => sendersFn() });
  const conversations = useQuery({
    queryKey: ["conversations", senderFilter],
    queryFn: () => convFn({ data: { senderId: senderFilter === "all" ? null : senderFilter } }),
    refetchInterval: 15000,
  });
  const messages = useInfiniteQuery({
    queryKey: ["lead-messages", selectedLeadId, search],
    queryFn: ({ pageParam }) => {
      if (!selectedLeadId) return Promise.resolve({ messages: [], hasMore: false, nextCursor: null });
      return msgFn({ data: { leadId: selectedLeadId, before: pageParam, search } });
    },
    initialPageParam: null as HistoryCursor | null,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    enabled: !!selectedLeadId,
    staleTime: 8_000,
    refetchInterval: 15000,
  });
  const history = useMemo(() => mergeHistory(messages.data?.pages ?? []), [messages.data]);
  useEffect(() => {
    const channel = supabase.channel("lead_messages_stream").on("postgres_changes", {
      event: "INSERT", schema: "public", table: "lead_messages",
    }, (payload) => {
      qc.invalidateQueries({ queryKey: ["conversations"] });
      const current = selectedLeadRef.current;
      if (payload.new['lead_id'] === current) qc.invalidateQueries({ queryKey: ["lead-messages", current] });
    }).subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [qc]);
  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    if (scrollAnchor.current) {
      element.scrollTop = scrollAnchor.current.top + element.scrollHeight - scrollAnchor.current.height;
      scrollAnchor.current = null;
      return;
    }
    const latest = history.at(-1)?.id ?? "";
    if (!search && latest !== previousLatest.current) element.scrollTop = element.scrollHeight;
    previousLatest.current = latest;
  }, [history, search]);
  const selectedConv = conversations.data?.find((conversation) => conversation.lead_id === selectedLeadId);
  const visibleConversations = useMemo(() => {
    const term = conversationSearch.trim().toLocaleLowerCase();
    const digits = term.replace(/\D/g, "");
    return (conversations.data ?? []).filter((c) => {
      const matches = `${c.lead.name} ${c.lead.whatsapp_name ?? ""} ${c.lead.phone}`.toLocaleLowerCase().includes(term)
        || (digits.length > 0 && c.lead.phone.replace(/\D/g, "").includes(digits));
      return matches && (!unreadOnly || c.unread_count > 0);
    });
  }, [conversations.data, conversationSearch, unreadOnly]);
  const draft = selectedLeadId ? drafts[selectedLeadId] ?? "" : "";
  const replyMutation = useMutation({
    mutationFn: ({ leadId, text }: { leadId: string; text: string }) => replyFn({ data: { leadId, message: text } }),
    onSuccess: (_, sent) => {
      setDrafts((current) => ({ ...current, [sent.leadId]: "" }));
      qc.invalidateQueries({ queryKey: ["lead-messages", sent.leadId] });
      qc.invalidateQueries({ queryKey: ["conversations"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Gagal hantar"),
  });
  function selectThread(leadId: string | null) {
    setSelectedLeadId(leadId);
    setMessageSearch(""); setSearch("");
    previousLatest.current = ""; scrollAnchor.current = null;
  }
  function send() {
    if (selectedLeadId && draft.trim() && !replyMutation.isPending) replyMutation.mutate({ leadId: selectedLeadId, text: draft.trim() });
  }
  async function older() {
    const element = scrollRef.current;
    if (element) scrollAnchor.current = { height: element.scrollHeight, top: element.scrollTop };
    try { await messages.fetchNextPage(); } catch { scrollAnchor.current = null; }
  }
  async function exportChat() {
    if (!selectedLeadId || !selectedConv || exporting) return;
    const leadId = selectedLeadId;
    const contact = { name: selectedConv.lead.name as string, phone: selectedConv.lead.phone as string };
    setExporting(true);
    try {
      const pages: { messages: HistoryMessage[] }[] = [];
      let before: HistoryCursor | null = null;
      do {
        const page = await msgFn({ data: { leadId, before, markRead: false } });
        pages.push(page);
        before = page.nextCursor;
      } while (before);
      const rows = mergeHistory(pages);
      const url = URL.createObjectURL(new Blob([exportHistoryText(contact, rows)], { type: "text/plain;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url; link.download = `sejarah-${contact.phone.replace(/[^\d+]/g, "")}.txt`;
      link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(`${rows.length} mesej dieksport`);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Gagal eksport sejarah"); }
    finally { setExporting(false); }
  }
  return (
    <div className="flex h-[calc(100dvh-9rem)] min-h-[480px] min-w-0 flex-col gap-4 sm:h-[calc(100dvh-10rem)]">
      <div className="page-heading flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div><h1 className="text-2xl font-semibold">Live Chat</h1><p className="text-sm text-muted-foreground">Perbualan & sejarah mesej</p></div>
        <div className="flex min-w-0 items-center gap-2"><Filter className="h-4 w-4 shrink-0 text-muted-foreground" />
          <Select value={senderFilter} onValueChange={(value) => { setSenderFilter(value); selectThread(null); }}>
            <SelectTrigger aria-label="Tapis nombor sender" className="w-full sm:w-64"><SelectValue placeholder="Semua nombor" /></SelectTrigger>
            <SelectContent><SelectItem value="all">Semua nombor</SelectItem>{(senders.data ?? []).map((sender) => <SelectItem key={sender.id} value={sender.id}>{sender.label} · {sender.phone_number}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
      <div className="grid min-h-0 min-w-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <Card className={`min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border-t-2 border-t-obsidian ${selectedLeadId ? "hidden lg:flex" : "flex"}`}>
          <div className="space-y-3 border-b p-3">
            <div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Cari nama atau telefon" placeholder="Cari nama atau telefon" value={conversationSearch} onChange={(e) => setConversationSearch(e.target.value)} className="pl-9" /></div>
            <div className="flex items-center justify-between gap-2"><span className="text-xs text-muted-foreground">{visibleConversations.length} perbualan</span><Button variant={unreadOnly ? "secondary" : "ghost"} size="sm" aria-pressed={unreadOnly} onClick={() => setUnreadOnly(!unreadOnly)}>Belum dibaca</Button></div>
          </div>
          <div className="flex-1 divide-y overflow-y-auto">
            {conversations.isPending && <div className="p-6 text-center text-sm text-muted-foreground">Memuatkan perbualan…</div>}
            {conversations.isError && <div className="space-y-2 p-4 text-sm text-destructive">Perbualan tidak dapat dimuatkan.<Button variant="outline" size="sm" onClick={() => conversations.refetch()}><RefreshCw />Cuba semula</Button></div>}
            {visibleConversations.map((conversation) => <Button key={conversation.lead_id} variant="ghost" onClick={() => selectThread(conversation.lead_id)} className={`h-auto w-full justify-start gap-3 whitespace-normal rounded-none p-3 text-left ${conversation.lead_id === selectedLeadId ? "bg-muted" : ""}`}>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 text-primary">{conversation.lead.whatsapp_pp_url ? <img src={conversation.lead.whatsapp_pp_url} alt="" loading="lazy" className="h-full w-full object-cover" /> : <User className="h-5 w-5" />}</div>
              <div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2"><span className="truncate text-sm font-medium">{conversation.lead.whatsapp_name || conversation.lead.name}</span><span className="shrink-0 text-[10px] text-muted-foreground">{historyTime(conversation.last_message.created_at)}</span></div><div className="mt-1 flex items-center gap-2"><span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{conversation.last_message.content || `[${conversation.last_message.message_type}]`}</span>{conversation.unread_count > 0 && <Badge className="h-5 rounded-full bg-crimson px-1.5 text-[10px] text-crimson-foreground">{conversation.unread_count}</Badge>}</div></div>
            </Button>)}
            {!conversations.isPending && !conversations.isError && visibleConversations.length === 0 && <div className="p-8 text-center text-sm text-muted-foreground">Tiada perbualan ditemui.</div>}
          </div>
        </Card>
        <Card className={`min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border-t-2 border-t-crimson ${selectedLeadId ? "flex" : "hidden lg:flex"}`}>
          {selectedConv ? <>
            <div className="flex items-center gap-2 border-b p-3"><Button variant="ghost" size="icon" className="shrink-0 lg:hidden" aria-label="Kembali ke perbualan" onClick={() => selectThread(null)}><ArrowLeft /></Button><div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{selectedConv.lead.whatsapp_name || selectedConv.lead.name}</div><div className="text-xs text-muted-foreground">{selectedConv.lead.phone}</div></div><Badge variant="outline" className="hidden sm:inline-flex">{selectedConv.lead.followup_status}</Badge><Button variant="ghost" size="icon" title="Eksport semua sejarah" aria-label="Eksport semua sejarah" disabled={exporting} onClick={exportChat}>{exporting ? <Loader2 className="animate-spin" /> : <Download />}</Button></div>
            <div className="flex items-center gap-2 border-b px-3 py-2"><Search className="h-4 w-4 shrink-0 text-muted-foreground" /><Input aria-label="Cari dalam sejarah mesej" placeholder="Cari dalam sejarah mesej" value={messageSearch} onChange={(e) => setMessageSearch(e.target.value)} maxLength={200} /><span className="shrink-0 text-xs text-muted-foreground">{history.length} mesej</span></div>
            <div ref={scrollRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-muted/20 p-3 sm:p-4">
              {messages.hasNextPage && <div className="text-center"><Button variant="outline" size="sm" disabled={messages.isFetchingNextPage} onClick={older}>{messages.isFetchingNextPage && <Loader2 className="animate-spin" />}Muat sejarah terdahulu</Button></div>}
              {messages.isPending && <div className="py-8 text-center text-sm text-muted-foreground">Memuatkan sejarah…</div>}
              {messages.isError && <div className="space-y-2 py-6 text-center text-sm text-destructive">Sejarah tidak dapat dimuatkan.<Button variant="outline" size="sm" onClick={() => messages.refetch()}>Cuba semula</Button></div>}
              {!messages.isPending && !messages.isError && history.length === 0 && <div className="py-8 text-center text-sm text-muted-foreground">{search ? "Tiada mesej sepadan." : "Tiada mesej disimpan."}</div>}
              {history.map((message, index) => <div key={message.id} className="space-y-2">{(!history[index - 1] || historyDay(history[index - 1]?.created_at ?? message.created_at) !== historyDay(message.created_at)) && <div className="py-2 text-center"><span className="rounded bg-muted px-3 py-1 text-[11px] text-muted-foreground">{historyDay(message.created_at)}</span></div>}<HistoryBubble message={message} /></div>)}
            </div>
            <div className="flex shrink-0 gap-2 border-t p-3"><Textarea aria-label="Mesej balasan" rows={2} value={draft} onChange={(e) => { if (selectedLeadId) setDrafts((current) => ({ ...current, [selectedLeadId]: e.target.value })); }} placeholder="Taip mesej…" onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} /><Button aria-label="Hantar mesej" size="icon" onClick={send} disabled={!draft.trim() || replyMutation.isPending}>{replyMutation.isPending ? <Loader2 className="animate-spin" /> : <Send />}</Button></div>
          </> : <div className="flex flex-1 flex-col items-center justify-center gap-3 text-sm text-muted-foreground"><MessageSquare className="h-8 w-8 text-crimson" />Pilih perbualan</div>}
        </Card>
      </div>
    </div>
  );
}
