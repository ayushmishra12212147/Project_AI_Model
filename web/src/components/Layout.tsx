import React, { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  QrCode,
  User,
  Sliders,
  Calendar,
  MessageSquare,
  Brain,
  Clock,
  Terminal,
  PlaySquare,
  LogOut,
  Pause,
  Play,
  AlertOctagon
} from "lucide-react";
import { useAuth } from "../auth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api";
import { StatusBadge } from "./StatusBadge";
import { ConfirmDialog } from "./ConfirmDialog";

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [panicModalOpen, setPanicModalOpen] = useState(false);

  // Poll status every 10s
  const { data: status } = useQuery({
    queryKey: ["status"],
    queryFn: () => apiFetch("/api/status"),
    refetchInterval: 10_000
  });

  const togglePauseMutation = useMutation({
    mutationFn: () => {
      const endpoint = status?.botEnabled ? "/api/control/pause" : "/api/control/resume";
      return apiFetch(endpoint, { method: "POST" });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["status"] });
    }
  });

  const panicMutation = useMutation({
    mutationFn: () => apiFetch("/api/control/panic", { method: "POST" }),
    onSuccess: () => {
      setPanicModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ["status"] });
    }
  });

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const navItems = [
    { to: "/", icon: LayoutDashboard, label: "Dashboard", end: true },
    { to: "/connect", icon: QrCode, label: "Connect WhatsApp" },
    { to: "/persona", icon: User, label: "Persona" },
    { to: "/settings", icon: Sliders, label: "Settings" },
    { to: "/plan", icon: Calendar, label: "Today's Plan" },
    { to: "/chat", icon: MessageSquare, label: "Chat" },
    { to: "/memories", icon: Brain, label: "Memories" },
    { to: "/scheduled", icon: Clock, label: "Scheduled" },
    { to: "/logs", icon: Terminal, label: "Logs" },
    { to: "/simulator", icon: PlaySquare, label: "Simulator" }
  ];

  return (
    <div className="flex h-screen bg-slate-950 text-slate-100 overflow-hidden">
      {/* Sidebar Desktop */}
      <aside className="w-64 bg-slate-900 border-r border-slate-800 flex flex-col shrink-0">
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-pink-500 to-rose-400 flex items-center justify-center shadow-lg shadow-pink-500/20 font-bold text-white text-lg">
              A
            </div>
            <div>
              <h1 className="font-semibold text-slate-100 text-sm">Ananya</h1>
              <p className="text-xs text-slate-400">AI Companion</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition ${
                  isActive
                    ? "bg-pink-600/10 text-pink-400 border border-pink-500/20"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
                }`
              }
            >
              <item.icon className="w-4 h-4" />
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Bottom controls */}
        <div className="p-4 border-t border-slate-800 space-y-3">
          <button
            onClick={() => setPanicModalOpen(true)}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 rounded-lg transition"
          >
            <AlertOctagon className="w-3.5 h-3.5" />
            Panic Stop
          </button>

          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-slate-400">@{user?.username}</span>
            <button
              onClick={handleLogout}
              className="text-slate-400 hover:text-rose-400 transition"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header */}
        <header className="h-16 px-6 bg-slate-900/60 border-b border-slate-800 flex items-center justify-between shrink-0 backdrop-blur-md">
          <div className="flex items-center gap-4">
            <StatusBadge status={status?.wa?.status || "stopped"} phone={status?.wa?.phone} />
            {status?.chatPaused && (
              <span className="px-2.5 py-0.5 rounded text-xs font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
                Chat Paused
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => togglePauseMutation.mutate()}
              className={`flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition ${
                status?.botEnabled
                  ? "bg-amber-500/10 text-amber-400 border-amber-500/20 hover:bg-amber-500/20"
                  : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20"
              }`}
            >
              {status?.botEnabled ? (
                <>
                  <Pause className="w-3.5 h-3.5" /> Pause Bot
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" /> Resume Bot
                </>
              )}
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto p-6 bg-slate-950">
          <Outlet />
        </main>
      </div>

      <ConfirmDialog
        isOpen={panicModalOpen}
        title="Activate Panic Stop?"
        message="This will instantly pause the bot, stop the WhatsApp connection, and cancel all pending scheduled jobs."
        confirmText="Yes, Panic Stop"
        isDestructive={true}
        onConfirm={() => panicMutation.mutate()}
        onCancel={() => setPanicModalOpen(false)}
      />
    </div>
  );
}
