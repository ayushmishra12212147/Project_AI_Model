import React, { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api";
import { Play, RotateCcw, LogOut, CheckCircle2, QrCode } from "lucide-react";
import { StatusBadge } from "../components/StatusBadge";
import { ConfirmDialog } from "../components/ConfirmDialog";

export function Connect() {
  const queryClient = useQueryClient();
  const [liveQr, setLiveQr] = useState<string | null>(null);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);

  const { data: status } = useQuery({
    queryKey: ["status"],
    queryFn: () => apiFetch("/api/status"),
    refetchInterval: 5_000
  });

  // Listen to SSE feed for live QR and state updates
  useEffect(() => {
    const sse = new EventSource("/api/wa/events");

    sse.addEventListener("qr", (e) => {
      try {
        const data = JSON.parse(e.data);
        setLiveQr(data.qr);
      } catch (err) {}
    });

    sse.addEventListener("status", (e) => {
      try {
        const state = JSON.parse(e.data);
        if (state.status === "ready") {
          setLiveQr(null);
        }
        queryClient.invalidateQueries({ queryKey: ["status"] });
      } catch (err) {}
    });

    return () => {
      sse.close();
    };
  }, [queryClient]);

  const startMutation = useMutation({
    mutationFn: () => apiFetch("/api/wa/start", { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["status"] })
  });

  const restartMutation = useMutation({
    mutationFn: () => apiFetch("/api/wa/restart", { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["status"] })
  });

  const logoutMutation = useMutation({
    mutationFn: () => apiFetch("/api/wa/logout", { method: "POST" }),
    onSuccess: () => {
      setLogoutModalOpen(false);
      setLiveQr(null);
      queryClient.invalidateQueries({ queryKey: ["status"] });
    }
  });

  const isReady = status?.wa?.status === "ready";

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div>
        <h2 className="text-xl font-bold text-slate-100">Connect WhatsApp</h2>
        <p className="text-sm text-slate-400 mt-1">
          Link her dedicated WhatsApp phone number using Linked Devices.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
        {/* Left: QR Box */}
        <div className="p-8 bg-slate-900 border border-slate-800 rounded-2xl flex flex-col items-center justify-center text-center space-y-6">
          <div className="flex items-center gap-2">
            <StatusBadge status={status?.wa?.status || "stopped"} phone={status?.wa?.phone} />
          </div>

          {isReady ? (
            <div className="py-12 flex flex-col items-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-emerald-500/10 text-emerald-400 flex items-center justify-center border border-emerald-500/20">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div>
                <h4 className="text-base font-semibold text-slate-100">Session Linked & Ready</h4>
                <p className="text-xs text-slate-400 mt-1">
                  Connected as +{status?.wa?.phone || "Unknown"}
                </p>
              </div>
            </div>
          ) : liveQr ? (
            <div className="p-4 bg-white rounded-xl shadow-2xl">
              <QRCodeSVG value={liveQr} size={240} level="M" />
            </div>
          ) : (
            <div className="py-16 flex flex-col items-center text-slate-500 space-y-3">
              <QrCode className="w-12 h-12 stroke-[1.5]" />
              <p className="text-xs">Click Start to generate a QR code for linking.</p>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex items-center gap-3 w-full pt-2">
            {!isReady && (
              <button
                onClick={() => startMutation.mutate()}
                disabled={startMutation.isPending}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-pink-600 hover:bg-pink-500 text-white rounded-lg text-xs font-semibold shadow-lg shadow-pink-600/20 transition disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" /> Start
              </button>
            )}

            <button
              onClick={() => restartMutation.mutate()}
              disabled={restartMutation.isPending}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold transition disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Restart Client
            </button>

            {isReady && (
              <button
                onClick={() => setLogoutModalOpen(true)}
                className="flex items-center justify-center gap-2 px-4 py-2.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 rounded-lg text-xs font-semibold transition"
              >
                <LogOut className="w-3.5 h-3.5" /> Log out
              </button>
            )}
          </div>
        </div>

        {/* Right: Step-by-Step Instructions */}
        <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl space-y-5">
          <h3 className="text-sm font-semibold text-slate-200">How to link her WhatsApp account:</h3>
          <ol className="space-y-4 text-xs text-slate-400">
            <li className="flex items-start gap-3">
              <span className="w-5 h-5 rounded-full bg-slate-800 text-slate-300 font-semibold flex items-center justify-center shrink-0">
                1
              </span>
              <span>Open WhatsApp on her spare dedicated phone (NOT your owner number).</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-5 h-5 rounded-full bg-slate-800 text-slate-300 font-semibold flex items-center justify-center shrink-0">
                2
              </span>
              <span>Tap <strong>Settings</strong> (or 3 dots) &rarr; <strong>Linked devices</strong>.</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-5 h-5 rounded-full bg-slate-800 text-slate-300 font-semibold flex items-center justify-center shrink-0">
                3
              </span>
              <span>Tap <strong>Link a device</strong> and scan the QR code shown on the left.</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-5 h-5 rounded-full bg-slate-800 text-slate-300 font-semibold flex items-center justify-center shrink-0">
                4
              </span>
              <span>Once linked, status will turn to <strong>Connected</strong>. Send a test "hi" from your personal phone!</span>
            </li>
          </ol>

          <div className="p-3 bg-slate-800/60 rounded-xl text-xs text-slate-400 border border-slate-700/50">
            <span className="font-semibold text-slate-300">Note:</span> Keep the spare phone turned on with occasional internet. Open WhatsApp on it at least once every 14 days so WhatsApp does not automatically expire linked sessions.
          </div>
        </div>
      </div>

      <ConfirmDialog
        isOpen={logoutModalOpen}
        title="Log out and Wipe WhatsApp Session?"
        message="This will disconnect WhatsApp and delete the session data from disk. You will need to re-scan the QR code to connect again."
        confirmText="Log Out"
        isDestructive={true}
        onConfirm={() => logoutMutation.mutate()}
        onCancel={() => setLogoutModalOpen(false)}
      />
    </div>
  );
}
