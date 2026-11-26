import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api";
import { RotateCcw, Calendar as CalendarIcon, MapPin, Users, Bell } from "lucide-react";

export function Plan() {
  const queryClient = useQueryClient();
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split("T")[0]);

  const { data, isLoading } = useQuery({
    queryKey: ["plan", selectedDate],
    queryFn: () => apiFetch(`/api/plan?date=${selectedDate}`)
  });

  const regenMutation = useMutation({
    mutationFn: () => apiFetch("/api/plan/regenerate", { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["plan"] })
  });

  const isToday = selectedDate === new Date().toISOString().split("T")[0];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-100">Daily Life Routine</h2>
          <p className="text-sm text-slate-400 mt-1">
            Her simulated 24-hour activities, locations, companions, and shareable moments.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-slate-100"
          />
          {isToday && (
            <button
              onClick={() => regenMutation.mutate()}
              disabled={regenMutation.isPending}
              className="flex items-center gap-2 px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold transition disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {regenMutation.isPending ? "Regenerating..." : "Regenerate Today"}
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="text-slate-400 text-sm">Loading daily plan...</div>
      ) : data?.plan ? (
        <div className="space-y-6">
          {/* Header Summary Card */}
          <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl space-y-3">
            <div className="flex items-center gap-3">
              <span className="px-2.5 py-1 bg-pink-500/10 text-pink-400 border border-pink-500/20 rounded-md text-xs font-semibold uppercase">
                {data.plan.dayType}
              </span>
              <span className="text-xs text-slate-400">
                Mood: <strong className="text-slate-200">{data.plan.mood}</strong>
              </span>
              <span className="text-xs text-slate-500">
                Source: {data.plan.source}
              </span>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">{data.plan.summary}</p>
          </div>

          {/* Timeline of Activities */}
          <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl space-y-4">
            <h3 className="text-sm font-semibold text-slate-200">Scheduled Routine Timeline</h3>
            <div className="relative border-l-2 border-slate-800 ml-4 space-y-6 py-2">
              {(data.activities || []).map((act: any, idx: number) => {
                const startStr = new Date(act.startAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
                const endStr = new Date(act.endAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

                return (
                  <div key={idx} className="relative pl-6">
                    {/* Circle marker */}
                    <div
                      className={`absolute -left-[9px] top-1.5 w-4 h-4 rounded-full border-2 ${
                        act.announce
                          ? "bg-pink-500 border-pink-300 shadow-md shadow-pink-500/40"
                          : "bg-slate-900 border-slate-600"
                      }`}
                    />

                    <div className="p-4 bg-slate-800/40 hover:bg-slate-800/70 border border-slate-800 rounded-xl transition space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-pink-400">
                          {startStr} – {endStr}
                        </span>
                        <div className="flex items-center gap-2">
                          {act.announce && (
                            <span className="flex items-center gap-1 px-2 py-0.5 bg-pink-500/10 text-pink-400 rounded text-[10px] font-semibold">
                              <Bell className="w-2.5 h-2.5" /> Announce
                            </span>
                          )}
                          <span className="px-2 py-0.5 bg-slate-800 rounded text-[10px] text-slate-400 uppercase">
                            {act.kind}
                          </span>
                        </div>
                      </div>

                      <h4 className="text-sm font-semibold text-slate-100">{act.title}</h4>
                      <p className="text-xs text-slate-400">{act.details}</p>

                      <div className="flex items-center gap-4 pt-1 text-[11px] text-slate-500">
                        {act.location && (
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-slate-400" /> {act.location}
                          </span>
                        )}
                        {act.people && act.people.length > 0 && (
                          <span className="flex items-center gap-1">
                            <Users className="w-3 h-3 text-slate-400" /> {act.people.join(", ")}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="p-8 text-center text-slate-500 text-sm bg-slate-900 rounded-2xl border border-slate-800">
          No daily plan available for this date.
        </div>
      )}
    </div>
  );
}
