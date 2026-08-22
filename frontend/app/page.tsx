"use client";

import { useState } from "react";
import { useCurrentUser } from "@/contexts/CurrentUserContext";
import ProfileCompletionForm from "@/components/ProfileCompletionForm";
import RecommendationsView from "@/components/RecommendationsView";

/**
 * Dashboard — Phase 2.
 *
 * Gate logic:
 *   - profileComplete === false  →  show ProfileCompletionForm
 *   - profileComplete === true   →  show recommendations view
 *
 * profileComplete is initialised to false if current_skills is empty in the
 * session. This handles both newly created accounts AND pre-existing Phase 1
 * accounts that were created with empty skills.
 *
 * NOTE: current_skills is not persisted in UserSession/localStorage — we use
 * a simple boolean flag in component state, set to true after a successful PUT.
 * On next login the user will pass through the gate again only if they haven't
 * filled in skills (the backend still has them empty). In Phase 3 we should
 * persist the profile state in the session or fetch it on load.
 */
export default function DashboardPage() {
  const { session, logout } = useCurrentUser();

  // The backend returns ProfileResponse after PUT; we track completion locally.
  // Start as "complete" only if somehow skills were pre-populated (not possible
  // in current flow — all onboarding profiles start empty).
  const [profileComplete, setProfileComplete] = useState(false);

  if (!session) return null;

  function handleProfileComplete(_skills: string[], _background: string) {
    setProfileComplete(true);
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900">
      {/* Top nav */}
      <header className="border-b border-white/5 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-white font-bold text-sm tracking-tight">Career Digital Twin</span>
          <span className="text-slate-600 text-xs">/ dashboard</span>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right hidden sm:block">
            <p className="text-xs text-white font-medium">{session.name ?? "—"}</p>
            <p className="text-xs text-slate-500">{session.email}</p>
          </div>
          <button
            onClick={logout}
            className="text-xs text-slate-500 hover:text-white border border-white/10 hover:border-white/20
                       px-3 py-1.5 rounded-lg transition-all duration-150"
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-12">
        {!profileComplete ? (
          <ProfileCompletionForm
            profileId={session.profile_id}
            onComplete={handleProfileComplete}
          />
        ) : (
          <div className="space-y-8">
            {/* Welcome bar */}
            <div>
              <h1 className="text-2xl font-bold text-white">
                Welcome, <span className="text-indigo-400">{session.name ?? "there"}</span>
              </h1>
              <p className="text-sm text-slate-400 mt-1">
                Here are the roles that best match your profile.
              </p>
            </div>

            {/* Recommendations */}
            <RecommendationsView candidateId={session.profile_id} />

            {/* Debug panel — collapsed, useful for Phase 3 wiring */}
            <details className="text-xs text-slate-600 border border-white/5 rounded-lg p-4">
              <summary className="cursor-pointer hover:text-slate-400 transition-colors">
                Session debug info
              </summary>
              <pre className="mt-3 font-mono whitespace-pre-wrap break-all text-slate-500">
                {JSON.stringify(session, null, 2)}
              </pre>
            </details>
          </div>
        )}
      </main>
    </div>
  );
}
