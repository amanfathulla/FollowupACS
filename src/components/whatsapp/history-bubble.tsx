import { Copy, FileText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { historyTime, type HistoryMessage } from "@/lib/chat-history";

function safeMedia(url?: string | null) {
  if (!url) return null;
  try {
    return new URL(url).protocol === "https:" ? url : null;
  } catch { return null; }
}

export function HistoryBubble({ message }: { message: HistoryMessage }) {
  const outgoing = message.direction === "outbound";
  const media = safeMedia(message.media_url);
  async function copy() {
    try { await navigator.clipboard.writeText(message.content ?? ""); toast.success("Mesej disalin"); }
    catch { toast.error("Tidak dapat menyalin mesej"); }
  }
  return (
    <div className={`flex ${outgoing ? "justify-end" : "justify-start"}`}>
      <div className={`group min-w-0 max-w-[88%] rounded-lg px-3 py-2 text-sm sm:max-w-[75%] ${outgoing ? "bg-crimson text-crimson-foreground" : "border bg-card shadow-sm"}`}>
        {media && message.message_type === "image" && <a href={media} target="_blank" rel="noopener noreferrer"><img src={media} alt="Gambar mesej" loading="lazy" className="mb-2 max-h-64 w-full rounded object-contain" /></a>}
        {media && ["audio", "voice", "ptt"].includes(message.message_type) && <audio controls preload="none" src={media} className="mb-2 max-w-full" />}
        {media && message.message_type === "video" && <video controls preload="none" src={media} className="mb-2 max-h-64 max-w-full rounded" />}
        {media && !["image", "audio", "voice", "ptt", "video"].includes(message.message_type) && <Button asChild variant="outline" size="sm" className="mb-2 text-foreground"><a href={media} target="_blank" rel="noopener noreferrer"><FileText />Buka lampiran</a></Button>}
        {!media && message.message_type !== "text" && <div className="mb-1 text-xs opacity-70">[{message.message_type}]</div>}
        <div className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{message.content}</div>
        <div className="mt-1 flex items-center justify-end gap-2 text-[10px]">
          {message.content && <Button variant="ghost" size="icon" className="h-6 w-6 text-current" aria-label="Salin mesej" title="Salin mesej" onClick={copy}><Copy className="h-3 w-3" /></Button>}
          <span className="opacity-70">{historyTime(message.created_at)}</span>
        </div>
      </div>
    </div>
  );
}