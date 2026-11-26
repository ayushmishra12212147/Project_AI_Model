import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api";
import { Save, Eye, Plus, Trash2 } from "lucide-react";

export function Persona() {
  const queryClient = useQueryClient();
  const [promptPreview, setPromptPreview] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const { data: persona, isLoading } = useQuery({
    queryKey: ["persona"],
    queryFn: () => apiFetch("/api/persona")
  });

  const [form, setForm] = useState<any>(null);

  React.useEffect(() => {
    if (persona && !form) {
      setForm(persona);
    }
  }, [persona, form]);

  const updateMutation = useMutation({
    mutationFn: (data: any) => apiFetch("/api/persona", { method: "PUT", body: JSON.stringify(data) }),
    onSuccess: (updated) => {
      setForm(updated);
      setSuccessMsg("Persona updated successfully!");
      setTimeout(() => setSuccessMsg(null), 3000);
      queryClient.invalidateQueries({ queryKey: ["persona"] });
    }
  });

  const handleCastChange = (index: number, field: string, val: string) => {
    const cast = [...(form.cast || [])];
    cast[index] = { ...cast[index], [field]: val };
    setForm({ ...form, cast });
  };

  const addCastMember = () => {
    const cast = [...(form.cast || []), { name: "", role: "", notes: "" }];
    setForm({ ...form, cast });
  };

  const removeCastMember = (index: number) => {
    const cast = form.cast.filter((_: any, i: number) => i !== index);
    setForm({ ...form, cast });
  };

  const previewPrompt = async () => {
    const res = await apiFetch("/api/persona/preview-prompt");
    setPromptPreview(res.prompt);
  };

  if (isLoading || !form) {
    return <div className="text-slate-400 text-sm">Loading persona configuration...</div>;
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-100">Persona & Character</h2>
          <p className="text-sm text-slate-400 mt-1">
            Configure Ananya's personality, speaking style, backstory, and social circle.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={previewPrompt}
            className="flex items-center gap-2 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold transition"
          >
            <Eye className="w-3.5 h-3.5" /> Preview System Prompt
          </button>
          <button
            onClick={() => updateMutation.mutate(form)}
            disabled={updateMutation.isPending}
            className="flex items-center gap-2 px-4 py-2 bg-pink-600 hover:bg-pink-500 text-white rounded-lg text-xs font-semibold shadow-lg shadow-pink-600/20 transition disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" /> {updateMutation.isPending ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </div>

      {successMsg && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs rounded-lg">
          {successMsg}
        </div>
      )}

      <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl space-y-6">
        {/* Core Profile */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">Name</label>
            <input
              type="text"
              value={form.name || ""}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">Age</label>
            <input
              type="number"
              value={form.age || 25}
              onChange={(e) => setForm({ ...form, age: e.target.value })}
              className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">City</label>
            <input
              type="text"
              value={form.city || ""}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">Occupation</label>
            <input
              type="text"
              value={form.occupation || ""}
              onChange={(e) => setForm({ ...form, occupation: e.target.value })}
              className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">Fictional Employer</label>
            <input
              type="text"
              value={form.employerFictional || ""}
              onChange={(e) => setForm({ ...form, employerFictional: e.target.value })}
              className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">Personality</label>
          <textarea
            rows={3}
            value={form.personality || ""}
            onChange={(e) => setForm({ ...form, personality: e.target.value })}
            className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">Backstory</label>
          <textarea
            rows={3}
            value={form.background || ""}
            onChange={(e) => setForm({ ...form, background: e.target.value })}
            className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">Speaking Style (Hinglish guidelines)</label>
          <textarea
            rows={3}
            value={form.speakingStyle || ""}
            onChange={(e) => setForm({ ...form, speakingStyle: e.target.value })}
            className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 text-sm"
          />
        </div>

        {/* Cast list editor */}
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold text-slate-300 uppercase">
              People in her life (Cast)
            </label>
            <button
              onClick={addCastMember}
              className="flex items-center gap-1.5 text-xs text-pink-400 hover:text-pink-300 font-medium"
            >
              <Plus className="w-3.5 h-3.5" /> Add Person
            </button>
          </div>

          <div className="space-y-2">
            {(form.cast || []).map((c: any, index: number) => (
              <div key={index} className="flex items-center gap-3 p-3 bg-slate-800/60 rounded-xl border border-slate-750">
                <input
                  type="text"
                  placeholder="Name (e.g. Priya)"
                  value={c.name}
                  onChange={(e) => handleCastChange(index, "name", e.target.value)}
                  className="w-1/4 px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-slate-100"
                />
                <input
                  type="text"
                  placeholder="Role (e.g. Flatmate)"
                  value={c.role}
                  onChange={(e) => handleCastChange(index, "role", e.target.value)}
                  className="w-1/4 px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-slate-100"
                />
                <input
                  type="text"
                  placeholder="Notes / Context"
                  value={c.notes}
                  onChange={(e) => handleCastChange(index, "notes", e.target.value)}
                  className="flex-1 px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-slate-100"
                />
                <button
                  onClick={() => removeCastMember(index)}
                  className="text-slate-400 hover:text-rose-400 transition p-1"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">Content Level</label>
            <select
              value={form.contentLevel || "romantic_pg13"}
              onChange={(e) => setForm({ ...form, contentLevel: e.target.value })}
              className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 text-sm"
            >
              <option value="platonic">Platonic</option>
              <option value="romantic_pg13">Romantic PG-13 (Affectionate, non-explicit)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1.5">Boundaries</label>
            <input
              type="text"
              value={form.boundaries || ""}
              onChange={(e) => setForm({ ...form, boundaries: e.target.value })}
              className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 text-sm"
            />
          </div>
        </div>
      </div>

      {/* Modal for Prompt Preview */}
      {promptPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-3xl max-h-[85vh] bg-slate-900 border border-slate-800 rounded-2xl flex flex-col overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="font-semibold text-slate-200 text-sm">System Prompt Preview</h3>
              <button
                onClick={() => setPromptPreview(null)}
                className="text-xs text-slate-400 hover:text-white px-2 py-1 rounded bg-slate-800"
              >
                Close
              </button>
            </div>
            <div className="p-6 overflow-y-auto font-mono text-xs text-slate-300 whitespace-pre-wrap leading-relaxed">
              {promptPreview}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
