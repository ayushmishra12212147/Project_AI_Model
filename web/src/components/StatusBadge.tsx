import React from "react";

export function StatusBadge({ status, phone }: { status: string; phone?: string | null }) {
  let color = "bg-slate-700 text-slate-300";
  let label = status;

  if (status === "ready") {
    color = "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30";
    label = phone ? `Connected as +${phone}` : "Connected";
  } else if (status === "qr") {
    color = "bg-amber-500/20 text-amber-400 border border-amber-500/30 animate-pulse";
    label = "Scan QR to connect";
  } else if (status === "starting" || status === "authenticating") {
    color = "bg-blue-500/20 text-blue-400 border border-blue-500/30 animate-pulse";
    label = "Connecting...";
  } else if (status === "disconnected" || status === "auth_failure") {
    color = "bg-rose-500/20 text-rose-400 border border-rose-500/30";
    label = status === "auth_failure" ? "Auth Failure" : "Disconnected";
  }

  return (
    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium ${color}`}>
      <span className={`w-2 h-2 rounded-full ${status === "ready" ? "bg-emerald-400" : status === "qr" ? "bg-amber-400" : "bg-slate-400"}`} />
      {label}
    </span>
  );
}
