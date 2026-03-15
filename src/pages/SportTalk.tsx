import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { db } from "@/lib/firebase";
import {
  collection, addDoc, query, orderBy, limit, onSnapshot, serverTimestamp, Timestamp, deleteDoc, doc
} from "firebase/firestore";
import SiteHeader from "@/components/SiteHeader";
import BottomNav from "@/components/BottomNav";
import MobileBetSlipDrawer from "@/components/MobileBetSlipDrawer";
import { Send, MessageSquare, Shield } from "lucide-react";

interface ChatMessage {
  id: string;
  uid: string;
  name: string;
  text: string;
  createdAt: Timestamp | null;
}

// Content moderation: detect phone numbers, emails, links
const PHONE_REGEX = /(\+?\d[\d\s\-().]{7,}\d)/g;
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const LINK_REGEX = /(https?:\/\/[^\s]+|www\.[^\s]+|[a-zA-Z0-9-]+\.(com|org|net|io|co|me|app|dev|xyz|info|biz|us|uk|ug|ke|tz|ng)[^\s]*)/gi;

function containsProhibitedContent(text: string): string | null {
  if (PHONE_REGEX.test(text)) return "Phone numbers are not allowed in the chat.";
  if (EMAIL_REGEX.test(text)) return "Email addresses are not allowed in the chat.";
  if (LINK_REGEX.test(text)) return "Links are not allowed in the chat.";
  return null;
}

const SportTalk = () => {
  const { isLoggedIn, profile, user } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMsg, setNewMsg] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [betSlipOpen, setBetSlipOpen] = useState(false);
  const [sportsOpen, setSportsOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Listen to chat messages
  useEffect(() => {
    const q = query(collection(db, "sport_talk"), orderBy("createdAt", "desc"), limit(200));
    const unsub = onSnapshot(q, (snap) => {
      const msgs = snap.docs.map((d) => ({ id: d.id, ...d.data() } as ChatMessage)).reverse();
      setMessages(msgs);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    });
    return unsub;
  }, []);

  const handleSend = async () => {
    if (!newMsg.trim() || !isLoggedIn || !user) return;
    
    const violation = containsProhibitedContent(newMsg);
    if (violation) {
      setError(violation);
      setTimeout(() => setError(""), 3000);
      return;
    }

    setSending(true);
    setError("");
    try {
      await addDoc(collection(db, "sport_talk"), {
        uid: user.uid,
        name: profile?.fullName || profile?.email?.split("@")[0] || "Anonymous",
        text: newMsg.trim(),
        createdAt: serverTimestamp(),
      });
      setNewMsg("");
    } catch (e: any) {
      setError(e.message || "Failed to send");
    } finally {
      setSending(false);
    }
  };

  const formatTime = (ts: Timestamp | null) => {
    if (!ts) return "";
    const d = ts.toDate();
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };

  const formatDate = (ts: Timestamp | null) => {
    if (!ts) return "";
    return ts.toDate().toLocaleDateString([], { month: "short", day: "numeric" });
  };

  // Group messages by date
  let lastDate = "";

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <div className="pt-[58px] md:pt-[72px] pb-16 md:pb-4 max-w-2xl mx-auto flex flex-col" style={{ height: "calc(100vh - 0px)" }}>
        {/* Header */}
        <div className="px-4 py-3 border-b border-border bg-card flex items-center gap-2">
          <MessageSquare size={20} className="text-bet-blue" />
          <h1 className="text-sm font-bold text-foreground">Sport Talk</h1>
          <span className="text-[10px] text-muted-foreground ml-auto flex items-center gap-1">
            <Shield size={10} /> Moderated
          </span>
        </div>

        {/* Chat area */}
        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1 min-h-0 bg-background">
          {messages.length === 0 && (
            <div className="text-center py-12">
              <MessageSquare size={40} className="text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-xs text-muted-foreground">No messages yet. Start the conversation!</p>
            </div>
          )}
          {messages.map((msg) => {
            const isMe = msg.uid === user?.uid;
            const dateStr = formatDate(msg.createdAt);
            let showDate = false;
            if (dateStr !== lastDate) {
              showDate = true;
              lastDate = dateStr;
            }
            return (
              <div key={msg.id}>
                {showDate && (
                  <div className="text-center my-2">
                    <span className="text-[9px] bg-muted text-muted-foreground px-2 py-0.5 rounded-full">{dateStr}</span>
                  </div>
                )}
                <div className={`flex ${isMe ? "justify-end" : "justify-start"} mb-1`}>
                  <div className={`max-w-[80%] px-3 py-1.5 rounded-xl ${
                    isMe
                      ? "bg-[hsl(var(--bet-blue))] text-[hsl(var(--bet-blue-foreground))] rounded-br-sm"
                      : "bg-card border border-border text-foreground rounded-bl-sm"
                  }`}>
                    {!isMe && (
                      <div className="text-[9px] font-bold text-accent mb-0.5">{msg.name}</div>
                    )}
                    <p className="text-[11px] leading-relaxed break-words">{msg.text}</p>
                    <div className={`text-[8px] mt-0.5 ${isMe ? "text-white/60" : "text-muted-foreground"} text-right`}>
                      {formatTime(msg.createdAt)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        {/* Error */}
        {error && (
          <div className="px-3 py-1.5 bg-destructive/10 text-destructive text-[10px] font-medium text-center">
            {error}
          </div>
        )}

        {/* Input area */}
        <div className="px-3 py-2 border-t border-border bg-card flex-shrink-0">
          {isLoggedIn ? (
            <div className="flex gap-2 items-center">
              <input
                type="text"
                value={newMsg}
                onChange={(e) => setNewMsg(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleSend()}
                placeholder="Type a message..."
                maxLength={500}
                className="flex-1 h-9 px-3 text-xs bg-background border border-border rounded-full focus:outline-none focus:border-[hsl(var(--bet-blue))] text-foreground placeholder:text-muted-foreground"
              />
              <button
                onClick={handleSend}
                disabled={!newMsg.trim() || sending}
                className="w-9 h-9 rounded-full bg-[hsl(var(--bet-blue))] text-[hsl(var(--bet-blue-foreground))] flex items-center justify-center hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer"
              >
                <Send size={14} />
              </button>
            </div>
          ) : (
            <p className="text-center text-[11px] text-muted-foreground py-2">
              Please <span className="text-accent font-bold">log in</span> to join the conversation.
            </p>
          )}
          <p className="text-[8px] text-muted-foreground text-center mt-1">
            No phone numbers, emails, or links allowed.
          </p>
        </div>
      </div>
      <BottomNav onOpenBetSlip={() => setBetSlipOpen(true)} onOpenSports={() => setSportsOpen(false)} />
      <MobileBetSlipDrawer open={betSlipOpen} onClose={() => setBetSlipOpen(false)} />
    </div>
  );
};

export default SportTalk;
