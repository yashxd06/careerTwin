"use client";

import { useCurrentUser } from "@/contexts/CurrentUserContext";

/**
 * Dashboard placeholder — Phase 1 only.
 * Confirms the end-to-end identity flow is working: session stored in context,
 * correct profile_id and email displayed. Real dashboard UI comes in later phases.
 */
export default function DashboardPage() {
  const { session, logout } = useCurrentUser();

  // session is guaranteed non-null here (IdentityGate enforces it)
  if (!session) return null;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex flex-col items-center justify-center px-4">
      <div className="w-full max-w-lg">
        {/* Success card */}
        <div className="bg-white/5 backdrop-blur-sm border border-white/10 rounded-2xl p-8 shadow-2xl">
          {/* Status badge */}
          <div className="flex items-center gap-2 mb-6">
            <span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-medium text-emerald-400 uppercase tracking-widest">
              Session active
            </span>
          </div>

          <h1 className="text-2xl font-bold text-white mb-1">
            Welcome back,{" "}
            <span className="text-indigo-400">{session.name ?? "there"}</span>
          </h1>
          <p className="text-sm text-slate-400 mb-8">
            Your career profile is loaded and ready.
          </p>

          {/* Identity details */}
          <div className="space-y-3">
            <DetailRow label="Email" value={session.email} />
            <DetailRow label="Profile ID" value={session.profile_id} mono />
            <DetailRow label="User ID" value={session.user_id} mono />
          </div>

          {/* Phase 2 notice */}
          <div className="mt-8 rounded-xl bg-indigo-500/10 border border-indigo-500/20 px-4 py-3">
            <p className="text-xs text-indigo-300 leading-relaxed">
              <span className="font-semibold">Phase 1 complete.</span>{" "}
              Recommendations and gap analysis UI will be available in upcoming phases.
              Note: your profile needs skills filled in before recommendations can be generated.
            </p>
          </div>

          <button
            onClick={logout}
            className="mt-6 w-full py-2 rounded-lg border border-white/10 text-sm text-slate-400
                       hover:text-white hover:border-white/20 hover:bg-white/5
                       transition-all duration-150"
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}

function DetailRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 border-b border-white/5 last:border-0">
      <span className="text-xs font-medium text-slate-500 uppercase tracking-wide shrink-0">
        {label}
      </span>
      <span
        className={`text-sm text-right text-slate-200 break-all ${mono ? "font-mono text-xs" : ""}`}
      >
        {value}
      </span>
    </div>
  );
}
