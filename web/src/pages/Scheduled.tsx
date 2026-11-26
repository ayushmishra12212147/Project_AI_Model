import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api";
import { Send, XCircle } from "lucide-react";

export function Scheduled() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>("pending");

  const { data, isLoading } = useQuery({
    queryKey: ["scheduled", statusFilter],
    queryFn: () => {
      const q = statusFilter ? `?status=${statusFilter}` : "";
      return apiFetch(`/api/scheduled${q}`);
    },
    refetchInterval: 5_000
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/scheduled/${id}/cancel`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["scheduled"] })
  });

  const sendNowMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/scheduled/${id}/send-now`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["scheduled"] })
  });

  const scheduledList = data?.scheduled || [];

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-100">Scheduled Message Queue</h2>
          <p className="text-sm text-slate-400 mt-1">
            Pending proactive initiations, delayed replies, and scheduled event follow-ups.
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-slate-200"
        >
          <option value="pending">Pending</option>
          <option value="sent">Sent</option>
          <option value="skipped">Skipped</option>
          <option value="cancelled">Cancelled</option>
          <option value="">All Statuses</option>
        </select>
      </div>

      <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto">
        {isLoading ? (
          <div className="text-slate-500 text-xs py-8 text-center">Loading queue...</div>
        ) : scheduledList.length === 0 ? (
          <div className="text-slate-500 text-xs py-8 text-center">No scheduled messages found.</div>
        ) : (
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="border-b border-slate-800 text-slate-400 font-semibold uppercase text-[10px]">
              <tr>
                <th className="py-2.5">Kind</th>
                <th className="py-2.5">Subkind / Purpose</th>
                <th className="py-2.5">Due At</th>
                <th className="py-2.5">Status</th>
                <th className="py-2.5">Reason / Postpones</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {scheduledList.map((row: any) => {
                const dueStr = new Date(row.dueAt).toLocaleString();
                const isPending = row.status === "pending";

                return (
                  <tr key={row.id} className="hover:bg-slate-850/50">
                    <td className="py-3 font-semibold text-slate-200 capitalize">{row.kind}</td>
                    <td className="py-3 text-slate-400">{row.subkind || "—"}</td>
                    <td className="py-3 text-slate-300 font-mono text-[11px]">{dueStr}</td>
                    <td className="py-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          row.status === "sent"
                            ? "bg-emerald-500/10 text-emerald-400"
                            : row.status === "pending"
                            ? "bg-blue-500/10 text-blue-400"
                            : row.status === "skipped"
                            ? "bg-amber-500/10 text-amber-400"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="py-3 text-slate-400">
                      {row.skipReason || (row.postponeCount > 0 ? `Postponed ${row.postponeCount}x` : "—")}
                    </td>
                    <td className="py-3 text-right">
                      {isPending && (
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => sendNowMutation.mutate(row.id)}
                            className="flex items-center gap-1 px-2.5 py-1 bg-pink-600 hover:bg-pink-500 text-white rounded text-[11px] font-semibold transition"
                          >
                            <Send className="w-3 h-3" /> Send Now
                          </button>
                          <button
                            onClick={() => cancelMutation.mutate(row.id)}
                            className="flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-400 rounded text-[11px] font-semibold transition"
                          >
                            <XCircle className="w-3 h-3" /> Cancel
                          </button>
                        </div>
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
