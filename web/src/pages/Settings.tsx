import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api";
import { Save, RotateCcw } from "lucide-react";

export function Settings() {
  const queryClient = useQueryClient();
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const { data: settings, isLoading } = useQuery({
    queryKey: ["settings"],
    queryFn: () => apiFetch("/api/settings")
  });

  const [form, setForm] = useState<any>(null);

  React.useEffect(() => {
    if (settings && !form) {
      setForm(settings);
    }
  }, [settings, form]);

  const saveMutation = useMutation({
    mutationFn: (data: any) => apiFetch("/api/settings", { method: "PUT", body: JSON.stringify(data) }),
    onSuccess: (updated) => {
      setForm(updated);
      setSuccessMsg("Settings saved successfully!");
      setTimeout(() => setSuccessMsg(null), 3000);
      queryClient.invalidateQueries({ queryKey: ["settings"] });
    }
  });

  if (isLoading || !form) {
    return <div className="text-slate-400 text-sm">Loading configuration...</div>;
  }

  const daysOfWeek = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  const toggleWorkingDay = (dayIndex: number) => {
    const isoDay = dayIndex + 1;
    const current = form.workingDays || [];
    const updated = current.includes(isoDay)
      ? current.filter((d: number) => d !== isoDay)
      : [...current, isoDay].sort();
    setForm({ ...form, workingDays: updated });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-100">Behavior & Tuning Settings</h2>
          <p className="text-sm text-slate-400 mt-1">
            Customize quiet hours, reply cadence, proactive frequencies, and AI parameters.
          </p>
        </div>
        <button
          onClick={() => saveMutation.mutate(form)}
          disabled={saveMutation.isPending}
          className="flex items-center gap-2 px-4 py-2 bg-pink-600 hover:bg-pink-500 text-white rounded-lg text-xs font-semibold shadow-lg shadow-pink-600/20 transition disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" /> {saveMutation.isPending ? "Saving..." : "Save Settings"}
        </button>
      </div>

      {successMsg && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs rounded-lg">
          {successMsg}
        </div>
      )}

      {/* Quiet Hours */}
      <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-200">Quiet Hours (Sleeping Window)</h3>
            <p className="text-xs text-slate-400">
              She will not initiate chats or send regular replies during these hours (defers until she wakes up).
            </p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={form.quietHours?.enabled ?? true}
              onChange={(e) => setForm({ ...form, quietHours: { ...form.quietHours, enabled: e.target.checked } })}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-pink-500"></div>
          </label>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">Start Time (HH:mm)</label>
            <input
              type="text"
              value={form.quietHours?.start || "23:30"}
              onChange={(e) => setForm({ ...form, quietHours: { ...form.quietHours, start: e.target.value } })}
              className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">End Time (HH:mm)</label>
            <input
              type="text"
              value={form.quietHours?.end || "07:30"}
              onChange={(e) => setForm({ ...form, quietHours: { ...form.quietHours, end: e.target.value } })}
              className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 text-sm"
            />
          </div>
        </div>
      </div>

      {/* Reply Delays */}
      <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl space-y-4">
        <h3 className="text-sm font-semibold text-slate-200">Reply Delays & Cadence</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">
              Normal Min Delay (s)
            </label>
            <input
              type="number"
              value={form.replies?.minDelaySec || 60}
              onChange={(e) =>
                setForm({ ...form, replies: { ...form.replies, minDelaySec: Number(e.target.value) } })
              }
              className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">
              Normal Max Delay (s)
            </label>
            <input
              type="number"
              value={form.replies?.maxDelaySec || 900}
              onChange={(e) =>
                setForm({ ...form, replies: { ...form.replies, maxDelaySec: Number(e.target.value) } })
              }
              className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">
              Active Chat Window (min)
            </label>
            <input
              type="number"
              value={form.replies?.activeWindowMin || 10}
              onChange={(e) =>
                setForm({ ...form, replies: { ...form.replies, activeWindowMin: Number(e.target.value) } })
              }
              className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">
              Active Chat Delay (s)
            </label>
            <input
              type="number"
              value={form.replies?.activeMinDelaySec || 15}
              onChange={(e) =>
                setForm({ ...form, replies: { ...form.replies, activeMinDelaySec: Number(e.target.value) } })
              }
              className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">
              Urgent Delay Min (s)
            </label>
            <input
              type="number"
              value={form.replies?.urgentMinDelaySec || 5}
              onChange={(e) =>
                setForm({ ...form, replies: { ...form.replies, urgentMinDelaySec: Number(e.target.value) } })
              }
              className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">
              Max Bubbles per Reply
            </label>
            <input
              type="number"
              min={1}
              max={5}
              value={form.replies?.maxBubbles || 3}
              onChange={(e) =>
                setForm({ ...form, replies: { ...form.replies, maxBubbles: Number(e.target.value) } })
              }
              className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 text-sm"
            />
          </div>
        </div>
      </div>

      {/* Proactive & Initiations */}
      <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl space-y-4">
        <h3 className="text-sm font-semibold text-slate-200">Proactive Chat Limits</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">
              Max Proactive / Day
            </label>
            <input
              type="number"
              value={form.proactive?.maxPerDay || 8}
              onChange={(e) =>
                setForm({ ...form, proactive: { ...form.proactive, maxPerDay: Number(e.target.value) } })
              }
              className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">
              Min Gap Between Messages (min)
            </label>
            <input
              type="number"
              value={form.proactive?.minGapMin || 60}
              onChange={(e) =>
                setForm({ ...form, proactive: { ...form.proactive, minGapMin: Number(e.target.value) } })
              }
              className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">
              Streak Pause Threshold
            </label>
            <input
              type="number"
              value={form.proactive?.maxUnansweredBeforePause || 2}
              onChange={(e) =>
                setForm({
                  ...form,
                  proactive: { ...form.proactive, maxUnansweredBeforePause: Number(e.target.value) }
                })
              }
              className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 text-sm"
            />
          </div>
        </div>

        {/* Working Days */}
        <div className="pt-2">
          <label className="block text-xs font-semibold text-slate-300 uppercase mb-2">
            Working Days (Office / WFH schedule)
          </label>
          <div className="flex gap-2">
            {daysOfWeek.map((day, idx) => {
              const isSelected = (form.workingDays || []).includes(idx + 1);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleWorkingDay(idx)}
                  className={`w-10 h-10 rounded-lg text-xs font-bold transition ${
                    isSelected
                      ? "bg-pink-600 text-white shadow-md shadow-pink-600/30"
                      : "bg-slate-800 text-slate-400 hover:bg-slate-700"
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
