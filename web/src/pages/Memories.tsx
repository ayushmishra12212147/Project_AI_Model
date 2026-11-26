import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api";
import { Plus, Trash2, Archive, Star } from "lucide-react";
import { ConfirmDialog } from "../components/ConfirmDialog";

export function Memories() {
  const queryClient = useQueryClient();
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("active");
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const [newMemory, setNewMemory] = useState({
    category: "personal",
    content: "",
    importance: 3,
    eventAt: ""
  });

  const { data, isLoading } = useQuery({
    queryKey: ["memories", categoryFilter, statusFilter],
    queryFn: () => {
      const params = new URLSearchParams();
      if (categoryFilter) params.append("category", categoryFilter);
      if (statusFilter) params.append("status", statusFilter);
      return apiFetch(`/api/memories?${params.toString()}`);
    }
  });

  const addMutation = useMutation({
    mutationFn: (mem: any) => apiFetch("/api/memories", { method: "POST", body: JSON.stringify(mem) }),
    onSuccess: () => {
      setAddModalOpen(false);
      setNewMemory({ category: "personal", content: "", importance: 3, eventAt: "" });
      queryClient.invalidateQueries({ queryKey: ["memories"] });
    }
  });

  const toggleArchiveMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/api/memories/${id}`, { method: "PUT", body: JSON.stringify({ status }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["memories"] })
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/memories/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setDeleteTargetId(null);
      queryClient.invalidateQueries({ queryKey: ["memories"] });
    }
  });

  const memoriesList = data?.memories || [];

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-100">Owner Memories & Facts</h2>
          <p className="text-sm text-slate-400 mt-1">
            Persisted memories extracted from conversations or added manually.
          </p>
        </div>

        <button
          onClick={() => setAddModalOpen(true)}
          className="flex items-center gap-2 px-3.5 py-2 bg-pink-600 hover:bg-pink-500 text-white rounded-lg text-xs font-semibold shadow-lg shadow-pink-600/20 transition"
        >
          <Plus className="w-3.5 h-3.5" /> Add Memory
        </button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-slate-200"
        >
          <option value="">All Categories</option>
          <option value="personal">Personal</option>
          <option value="preference">Preference</option>
          <option value="work">Work</option>
          <option value="event">Event</option>
          <option value="conversation">Conversation</option>
          <option value="relationship">Relationship</option>
          <option value="inside_joke">Inside Joke</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-slate-200"
        >
          <option value="active">Active Memories</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {/* Memory Table / Cards */}
      <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl space-y-3">
        {isLoading ? (
          <div className="text-slate-500 text-xs py-8 text-center">Loading memories...</div>
        ) : memoriesList.length === 0 ? (
          <div className="text-slate-500 text-xs py-8 text-center">No memories found.</div>
        ) : (
          <div className="divide-y divide-slate-800">
            {memoriesList.map((m: any) => (
              <div key={m.id} className="py-3.5 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 bg-slate-800 text-slate-300 rounded text-[10px] uppercase font-semibold">
                      {m.category}
                    </span>
                    <span className="flex items-center gap-0.5 text-amber-400 text-xs">
                      {Array.from({ length: m.importance }).map((_, i) => (
                        <Star key={i} className="w-3 h-3 fill-amber-400" />
                      ))}
                    </span>
                    {m.eventAt && (
                      <span className="text-[11px] text-pink-400">
                        Event: {new Date(m.eventAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-200">{m.content}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() =>
                      toggleArchiveMutation.mutate({
                        id: m.id,
                        status: m.status === "active" ? "archived" : "active"
                      })
                    }
                    className="p-1.5 text-slate-400 hover:text-slate-200 transition"
                    title={m.status === "active" ? "Archive" : "Unarchive"}
                  >
                    <Archive className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setDeleteTargetId(m.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-400 transition"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Memory Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-100">Add New Memory</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Category</label>
                <select
                  value={newMemory.category}
                  onChange={(e) => setNewMemory({ ...newMemory, category: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-xs text-slate-100"
                >
                  <option value="personal">Personal</option>
                  <option value="preference">Preference</option>
                  <option value="work">Work</option>
                  <option value="event">Event</option>
                  <option value="conversation">Conversation</option>
                  <option value="relationship">Relationship</option>
                  <option value="inside_joke">Inside Joke</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Fact / Content</label>
                <textarea
                  rows={3}
                  value={newMemory.content}
                  onChange={(e) => setNewMemory({ ...newMemory, content: e.target.value })}
                  placeholder="e.g. He loves dark chocolate and hates coriander"
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-xs text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Importance (1-5)</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={newMemory.importance}
                    onChange={(e) => setNewMemory({ ...newMemory, importance: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-xs text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Event Date (optional)</label>
                  <input
                    type="date"
                    value={newMemory.eventAt}
                    onChange={(e) => setNewMemory({ ...newMemory, eventAt: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-xs text-slate-100"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setAddModalOpen(false)}
                className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold transition"
              >
                Cancel
              </button>
              <button
                onClick={() => addMutation.mutate(newMemory)}
                disabled={!newMemory.content.trim() || addMutation.isPending}
                className="px-4 py-1.5 bg-pink-600 hover:bg-pink-500 text-white rounded-lg text-xs font-semibold transition disabled:opacity-50"
              >
                Save Memory
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={!!deleteTargetId}
        title="Delete Memory?"
        message="Are you sure you want to delete this memory? This cannot be undone."
        confirmText="Delete"
        isDestructive={true}
        onConfirm={() => deleteTargetId && deleteMutation.mutate(deleteTargetId)}
        onCancel={() => setDeleteTargetId(null)}
      />
    </div>
  );
}
