import React from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../api";
import {
  MessageSquare,
  Clock,
  Sparkles,
  Activity,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownLeft
} from "lucide-react";
import { Link } from "react-router-dom";
import { StatusBadge } from "../components/StatusBadge";

export function Dashboard() {
  const { data: status, isLoading } = useQuery({
    queryKey: ["status"],
    queryFn: () => apiFetch("/api/status"),
    refetchInterval: 10_000
  });

  if (isLoading) {
    return <div className="text-slate-400 text-sm animate-pulse">Loading dashboard status...</div>;
  }

  const isDisconnected = status?.wa?.status === "disconnected" || status?.wa?.status === "stopped";

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Warning banner if disconnected */}
      {isDisconnected && (
        <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-center justify-between">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <h4 className="text-sm font-semibold text-amber-200">WhatsApp is not connected</h4>
              <p className="text-xs text-amber-300/80">Connect your WhatsApp session to send and receive messages.</p>
            </div>
          </div>
          <Link
            to="/connect"
            className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold rounded-lg transition"
          >
            Connect Now
          </Link>
        </div>
      )}

      {/* Main Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Connection Card */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-xl space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>WhatsApp Client</span>
            <StatusBadge status={status?.wa?.status || "stopped"} />
          </div>
          <div className="text-lg font-semibold text-slate-100">
            {status?.wa?.phone ? `+${status.wa.phone}` : "No Active Device"}
          </div>
          <p className="text-xs text-slate-500">
            {status?.wa?.pushname ? `Pushname: ${status.wa.pushname}` : "Pending link"}
          </p>
        </div>

        {/* Current Activity */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-xl space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Current Activity</span>
            <Activity className="w-4 h-4 text-pink-400" />
          </div>
          <div className="text-lg font-semibold text-slate-100 truncate">
            {status?.todayPlan?.currentActivity?.title || "Relaxing at home"}
          </div>
          <p className="text-xs text-slate-500 truncate">
            Mood: {status?.todayPlan?.mood || "Cheerful"}
          </p>
        </div>

        {/* Scheduled Jobs */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-xl space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Pending Scheduled</span>
            <Clock className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl font-bold text-slate-100">
            {status?.pendingScheduledCount ?? 0}
          </div>
          <p className="text-xs text-slate-500">Scheduled proactive / replies</p>
        </div>

        {/* AI Usage Today */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-xl space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>AI Calls Today</span>
            <Sparkles className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-2xl font-bold text-slate-100">
            {status?.aiUsageToday?.callsCount ?? 0}
          </div>
          <p className="text-xs text-slate-500">
            ~{status?.aiUsageToday?.totalTokens?.toLocaleString() ?? 0} tokens consumed
          </p>
        </div>
      </div>

      {/* Interaction Timeline & Plan Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Last Exchange Card */}
        <div className="p-6 bg-slate-900 border border-slate-800 rounded-xl space-y-4">
          <h3 className="text-sm font-semibold text-slate-200">Recent Activity Summary</h3>
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-500/10 text-blue-400 rounded-md">
                  <ArrowDownLeft className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs text-slate-400">Last Message from Owner</div>
                  <div className="text-sm font-medium text-slate-200">
                    {status?.lastInboundAt ? new Date(status.lastInboundAt).toLocaleString() : "None yet"}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-md">
                  <ArrowUpRight className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs text-slate-400">Last Outbound from Her</div>
                  <div className="text-sm font-medium text-slate-200">
                    {status?.lastOutboundAt ? new Date(status.lastOutboundAt).toLocaleString() : "None yet"}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Today's Day Plan Preview */}
        <div className="p-6 bg-slate-900 border border-slate-800 rounded-xl space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-200">Today's Routine</h3>
            <Link to="/plan" className="text-xs text-pink-400 hover:underline">
              View Full Plan &rarr;
            </Link>
          </div>

          {status?.todayPlan ? (
            <div className="space-y-2 text-sm text-slate-300">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 bg-slate-800 rounded text-xs text-slate-400">
                  {status.todayPlan.dayType}
                </span>
                <span className="text-xs text-pink-400 font-medium">Mood: {status.todayPlan.mood}</span>
              </div>
              <p className="text-slate-400 text-xs leading-relaxed mt-2">{status.todayPlan.summary}</p>
            </div>
          ) : (
            <p className="text-xs text-slate-500">No plan generated yet for today.</p>
          )}
        </div>
      </div>
    </div>
  );
}
