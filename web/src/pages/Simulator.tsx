import React, { useState, useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api";
import { Send, CheckCheck, Bot, Sparkles, User } from "lucide-react";

export function Simulator() {
  const queryClient = useQueryClient();
  const [inputText, setInputText] = useState("");
  const [isMedia, setIsMedia] = useState(false);
  const [mediaType, setMediaType] = useState("voice note");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const { data: chatData } = useQuery({
    queryKey: ["chat-messages"],
    queryFn: () => apiFetch("/api/chat/messages?limit=60"),
    refetchInterval: 3_000
  });

  // Listen to simulator SSE feed for realtime outbound replies
  useEffect(() => {
    const sse = new EventSource("/api/simulator/events");
    sse.addEventListener("outbound", () => {
      queryClient.invalidateQueries({ queryKey: ["chat-messages"] });
    });
    return () => {
      sse.close();
    };
  }, [queryClient]);

  const sendInboundMutation = useMutation({
    mutationFn: (payload: any) =>
      apiFetch("/api/simulator/inbound", { method: "POST", body: JSON.stringify(payload) }),
    onSuccess: () => {
      setInputText("");
      queryClient.invalidateQueries({ queryKey: ["chat-messages"] });
    }
  });

  const messages = chatData?.messages || [];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() && !isMedia) return;

    sendInboundMutation.mutate({
      body: inputText.trim(),
      isMedia,
      mediaType: isMedia ? mediaType : undefined
    });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-pink-400" /> WhatsApp Chat Simulator
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Test the entire AI companion pipeline locally without connecting a real phone.
          </p>
        </div>
      </div>

      <div className="h-[600px] flex flex-col bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
        {/* Messages Screen */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3 bg-slate-950/70">
          {messages.length === 0 ? (
            <div className="text-center py-20 text-slate-500 text-xs">
              Simulator is ready. Send an owner message below to start the conversation!
            </div>
          ) : (
            messages.map((m: any) => {
              const isOwner = m.direction === "in";
              const timeStr = new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isOwner ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[75%] rounded-2xl px-4 py-2.5 shadow-md ${
                      isOwner
                        ? "bg-slate-800 text-slate-100 rounded-br-none border border-slate-700"
                        : "bg-emerald-700/80 text-emerald-50 rounded-bl-none border border-emerald-600/30"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[10px] opacity-75 mb-1 font-semibold">
                      {isOwner ? (
                        <>
                          <User className="w-3 h-3 text-blue-400" /> You (Owner)
                        </>
                      ) : (
                        <>
                          <Bot className="w-3 h-3 text-pink-400" /> Ananya
                        </>
                      )}
                    </div>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">{m.body}</p>
                    <div className="flex items-center justify-end gap-1.5 mt-1 text-[10px] opacity-70">
                      <span>{timeStr}</span>
                      {m.kind && m.kind !== "user" && (
                        <span className="uppercase px-1 rounded bg-black/20 text-[9px]">
                          {m.kind}
                        </span>
                      )}
                      {isOwner && <CheckCheck className="w-3 h-3" />}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Simulator Input Controls */}
        <div className="p-4 bg-slate-900 border-t border-slate-800 space-y-3">
          <div className="flex items-center gap-4 text-xs text-slate-400">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isMedia}
                onChange={(e) => setIsMedia(e.target.checked)}
                className="rounded bg-slate-800 border-slate-700 text-pink-500 focus:ring-0"
              />
              <span>Send as Voice Note / Media</span>
            </label>

            {isMedia && (
              <select
                value={mediaType}
                onChange={(e) => setMediaType(e.target.value)}
                className="px-2 py-1 bg-slate-800 border border-slate-700 rounded text-xs text-slate-200"
              >
                <option value="voice note">Voice Note (audio/ogg)</option>
                <option value="image">Image (image/jpeg)</option>
                <option value="sticker">Sticker</option>
              </select>
            )}
          </div>

          <form onSubmit={handleSubmit} className="flex items-center gap-3">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={isMedia ? "Caption or leave empty to simulate audio..." : "Type a message as owner (e.g. 'Hey Ananya, kya kar rahi ho?')..."}
              className="flex-1 px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-slate-100 text-sm focus:outline-none focus:border-pink-500 transition"
            />
            <button
              type="submit"
              disabled={sendInboundMutation.isPending || (!inputText.trim() && !isMedia)}
              className="px-4 py-2.5 bg-pink-600 hover:bg-pink-500 text-white rounded-xl text-sm font-semibold shadow-lg shadow-pink-600/20 transition disabled:opacity-50 flex items-center gap-2"
            >
              <Send className="w-4 h-4" /> Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
