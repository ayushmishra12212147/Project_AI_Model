import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../api";
import { RotateCcw, Copy, Check } from "lucide-react";

export function Logs() {
  const [levelFilter, setLevelFilter] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["logs", levelFilter, typeFilter],
    queryFn: () => {
      const p = new URLSearchParams();
      if (levelFilter) p.append("level", levelFilter);
      if (typeFilter) p.append("type", typeFilter);
      return apiFetch(`/api/logs?${p.toString()}`);
    },
    refetchInterval: 5_000
  });

  const logsList = data?.logs || [];

  const copyLog = (log: any) => {
    navigator.clipboard.writeText(JSON.stringify(log, null, 2));
    setCopiedId(log.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-100">System & Bot Event Logs</h2>
          <p className="text-sm text-slate-400 mt-1">
            Structured logs from AI calls, WhatsApp connection events, guard decisions, and planner.
          </p>
        </div>

        <button
          onClick={() => refetch()}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold transition"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <select
          value={levelFilter}
          onChange={(e) => setLevelFilter(e.target.value)}
          className="px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-slate-200"
        >
          <option value="">All Levels</option>
          <option value="info">Info</option>
          <option value="warn">Warn</option>
          <option value="error">Error</option>
          <option value="debug">Debug</option>
        </select>

        <input
          type="text"
          placeholder="Filter by event type (e.g. ai, wa, guard)..."
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-slate-200 w-64"
        />
      </div>

      {/* Logs Table */}
      <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto">
        {isLoading ? (
          <div className="text-slate-500 text-xs py-8 text-center">Loading logs...</div>
        ) : logsList.length === 0 ? (
          <div className="text-slate-500 text-xs py-8 text-center">No logs found.</div>
        ) : (
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="border-b border-slate-800 text-slate-400 font-semibold uppercase text-[10px]">
              <tr>
                <th className="py-2.5">Timestamp</th>
                <th className="py-2.5">Level</th>
                <th className="py-2.5">Event Type</th>
                <th className="py-2.5">Message</th>
                <th className="py-2.5 text-right">Data</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono text-[11px]">
              {logsList.map((l: any) => {
                const tsStr = new Date(l.ts).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit"
                });

                return (
                  <tr key={l.id} className="hover:bg-slate-850/50">
                    <td className="py-2.5 text-slate-400">{tsStr}</td>
                    <td className="py-2.5">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-bold ${
                          l.level === "error"
                            ? "bg-rose-500/20 text-rose-400"
                            : l.level === "warn"
                            ? "bg-amber-500/20 text-amber-400"
                            : l.level === "info"
                            ? "bg-blue-500/20 text-blue-400"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {l.level}
                      </span>
                    </td>
                    <td className="py-2.5 font-semibold text-slate-300">{l.type}</td>
                    <td className="py-2.5 text-slate-200 max-w-md truncate font-sans">{l.message}</td>
                    <td className="py-2.5 text-right">
                      {l.data ? (
                        <button
                          onClick={() => copyLog(l)}
                          className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] inline-flex items-center gap-1"
                        >
                          {copiedId === l.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          JSON
                        </button>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
