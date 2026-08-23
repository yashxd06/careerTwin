"use client";

import { useState } from "react";
import { useCurrentUser } from "@/contexts/CurrentUserContext";
import ProfileCompletionForm from "@/components/ProfileCompletionForm";

/**
 * ProfilePage — read-only view of current skills and background, with an
 * inline Edit mode that reuses ProfileCompletionForm (pre-filled with current values).
 *
 * IMPORTANT: editing and saving skills does NOT retroactively alter past gap analyses.
 * History entries store a frozen snapshot of analysis_result at the time they were run.
 * HistoryView reads analysis_result directly from the stored JSON — it never re-fetches
 * or re-runs the analysis — so old entries are unaffected by skill changes here.
 */
export default function ProfilePage() {
  const { session, profile, refreshProfile } = useCurrentUser();
  const [editing, setEditing] = useState(false);

  if (!session || !profile) return null;

  async function handleSave(skills: string[], background: string) {
    // ProfileCompletionForm already called PUT /profiles/{id}.
    // Sync context so the completion gate and other views see the new skills.
    await refreshProfile();
    setEditing(false);
    // Suppress unused-var warning — skills/background already persisted by the form
    void skills;
    void background;
  }

  if (editing) {
    return (
      <div className="space-y-4">
        <button
          onClick={() => setEditing(false)}
          className="text-xs text-slate-500 hover:text-white transition-colors duration-150"
        >
          ← Cancel edit
        </button>
        <ProfileCompletionForm
          profileId={session.profile_id}
          initialSkills={profile.current_skills}
          initialBackground={profile.academic_background ?? ""}
          onComplete={handleSave}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-white">Your Profile</h2>
        <button
          onClick={() => setEditing(true)}
          className="text-xs text-indigo-400 hover:text-indigo-300 border border-indigo-500/30
                     hover:border-indigo-400/50 px-3 py-1.5 rounded-lg transition-all duration-150"
        >
          Edit profile
        </button>
      </div>

      {/* Skills */}
      <div className="bg-white/5 border border-white/10 rounded-2xl px-6 py-5">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-widest mb-3">
          Skills
        </p>
        {profile.current_skills.length === 0 ? (
          <p className="text-sm text-slate-500 italic">No skills added yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {profile.current_skills.map((skill) => (
              <span
                key={skill}
                className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium
                           bg-indigo-500/20 text-indigo-300 border border-indigo-500/30"
              >
                {skill}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Academic background */}
      <div className="bg-white/5 border border-white/10 rounded-2xl px-6 py-5">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-widest mb-3">
          Academic background
        </p>
        {profile.academic_background ? (
          <p className="text-sm text-slate-300 leading-relaxed">{profile.academic_background}</p>
        ) : (
          <p className="text-sm text-slate-500 italic">No background added yet.</p>
        )}
      </div>

      {/* Account info */}
      <div className="bg-white/5 border border-white/10 rounded-2xl px-6 py-5">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-widest mb-3">
          Account
        </p>
        <div className="space-y-2.5">
          <Row label="Name" value={session.name ?? "—"} />
          <Row label="Email" value={session.email} />
          <Row label="Profile ID" value={session.profile_id} mono />
        </div>
      </div>

      {/* History immutability note */}
      <div className="rounded-xl bg-white/5 border border-white/5 px-5 py-3">
        <p className="text-xs text-slate-500 leading-relaxed">
          <span className="font-medium text-slate-400">Note:</span> editing your skills
          does not retroactively change past gap analyses in History. Each history entry
          is a frozen snapshot of your profile at the time the analysis was run.
        </p>
      </div>
    </div>
  );
}

function Row({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-4 border-b border-white/5 pb-2.5 last:border-0 last:pb-0">
      <span className="text-xs text-slate-500 uppercase tracking-wide font-medium shrink-0">{label}</span>
      <span className={`text-sm text-slate-300 text-right break-all ${mono ? "font-mono text-xs" : ""}`}>
        {value}
      </span>
    </div>
  );
}
