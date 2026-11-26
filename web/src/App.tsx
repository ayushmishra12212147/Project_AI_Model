import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "./auth";
import { Layout } from "./components/Layout";
import { Login } from "./pages/Login";
import { Dashboard } from "./pages/Dashboard";
import { Connect } from "./pages/Connect";
import { Persona } from "./pages/Persona";
import { Settings } from "./pages/Settings";
import { Plan } from "./pages/Plan";
import { Chat } from "./pages/Chat";
import { Memories } from "./pages/Memories";
import { Scheduled } from "./pages/Scheduled";
import { Logs } from "./pages/Logs";
import { Simulator } from "./pages/Simulator";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false
    }
  }
});

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400 text-sm">
        Loading...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Dashboard />} />
              <Route path="connect" element={<Connect />} />
              <Route path="persona" element={<Persona />} />
              <Route path="settings" element={<Settings />} />
              <Route path="plan" element={<Plan />} />
              <Route path="chat" element={<Chat />} />
              <Route path="memories" element={<Memories />} />
              <Route path="scheduled" element={<Scheduled />} />
              <Route path="logs" element={<Logs />} />
              <Route path="simulator" element={<Simulator />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
