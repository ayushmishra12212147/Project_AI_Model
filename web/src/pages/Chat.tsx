import React, { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api";
import { Send, Check, CheckCheck } from "lucide-react";

export function Chat() {
  const queryClient = useQueryClient();
  const [inputText, setInputText] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const { data: chatData, isLoading } = useQuery({
    queryKey: ["chat-messages"],
    queryFn: () => apiFetch("/api/chat/messages?limit=60"),
    refetchInterval: 4_000
  });

  const sendMutation = useMutation({
    mutationFn: (text: string) =>
      apiFetch("/api/chat/manual-send", { method: "POST", body: JSON.stringify({ text }) }),
    onSuccess: () => {
      setInputText("");
      queryClient.invalidateQueries({ queryKey: ["chat-messages"] });
    }
  });

  const messages = chatData?.messages || [];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    sendMutation.mutate(inputText.trim());
  };

  return (
    <div className="max-w-4xl mx-auto h-[calc(100vh-8rem)] flex flex-col bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
      {/* Top Header */}
      <div className="px-6 py-3.5 bg-slate-850 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-pink-500 to-rose-400 flex items-center justify-center font-bold text-white text-xs">
            A
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-100">WhatsApp Messages</h3>
            <p className="text-[11px] text-slate-400">Live chat conversation history</p>
          </div>
        </div>
      </div>

      {/* Messages Scroll View */}
      <div className="flex-1 overflow-y-auto p-6 space-y-3 bg-slate-950/60">
        {isLoading ? (
          <div className="text-slate-500 text-xs text-center py-8">Loading messages...</div>
        ) : messages.length === 0 ? (
          <div className="text-slate-500 text-xs text-center py-8">No messages recorded yet.</div>
        ) : (
          messages.map((m: any) => {
            const isMe = m.direction === "out"; // Her message
            const timeStr = new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

            return (
              <div
                key={m.id}
                className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[75%] rounded-2xl px-4 py-2.5 shadow-md ${
                    isMe
                      ? "bg-emerald-700/80 text-emerald-50 rounded-br-none border border-emerald-600/30"
                      : "bg-slate-800 text-slate-100 rounded-bl-none border border-slate-700"
                  }`}
                >
                  <p className="text-sm leading-relaxed whitespace-pre-wrap">{m.body}</p>
                  <div className="flex items-center justify-end gap-1.5 mt-1 text-[10px] opacity-70">
                    <span>{timeStr}</span>
                    {m.kind && m.kind !== "user" && (
                      <span className="uppercase px-1 rounded bg-black/20 text-[9px]">
                        {m.kind}
                      </span>
                    )}
                    {isMe && <CheckCheck className="w-3 h-3" />}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Manual Send Input Box */}
      <div className="bg-slate-900 border-t border-slate-800 p-3">
        {sendMutation.isError && (
          <div className="mb-2 px-3 py-1.5 bg-rose-500/10 border border-rose-500/30 rounded-lg text-rose-400 text-xs flex items-center justify-between">
            <span>Failed to send: {(sendMutation.error as any)?.message || "Unknown error"}</span>
            <button
              type="button"
              onClick={() => sendMutation.reset()}
              className="text-[11px] underline ml-2 opacity-80 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}
        <form onSubmit={handleSend} className="flex items-center gap-3">
          <input
            type="text"
            value={inputText}
            onChange={(e) => {
              if (sendMutation.isError) sendMutation.reset();
              setInputText(e.target.value);
            }}
            placeholder="Send a manual message as Ananya..."
            className="flex-1 px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-slate-100 text-sm focus:outline-none focus:border-pink-500 transition"
          />
          <button
            type="submit"
            disabled={sendMutation.isPending || !inputText.trim()}
            className="px-4 py-2.5 bg-pink-600 hover:bg-pink-500 text-white rounded-xl text-sm font-semibold shadow-lg shadow-pink-600/20 transition disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
