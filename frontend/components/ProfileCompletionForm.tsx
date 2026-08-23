"use client";

import { useState, type KeyboardEvent } from "react";
import { updateProfile } from "@/lib/api";

interface Props {
  profileId: string;
  onComplete: (skills: string[], background: string) => void;
  initialSkills?: string[];
  initialBackground?: string;
}

export default function ProfileCompletionForm({
  profileId,
  onComplete,
  initialSkills = [],
  initialBackground = "",
}: Props) {
  const [skills, setSkills] = useState<string[]>(initialSkills);
  const [inputValue, setInputValue] = useState("");
  const [background, setBackground] = useState(initialBackground);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function addSkill(raw: string) {
    const trimmed = raw.trim();
    if (trimmed && !skills.includes(trimmed)) {
      setSkills((prev) => [...prev, trimmed]);
    }
    setInputValue("");
  }

  function handleSkillKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addSkill(inputValue);
    } else if (e.key === "Backspace" && inputValue === "" && skills.length > 0) {
      setSkills((prev) => prev.slice(0, -1));
    }
  }

  function removeSkill(skill: string) {
    setSkills((prev) => prev.filter((s) => s !== skill));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    // Flush any pending input value into skills list before submitting
    const finalSkills = inputValue.trim()
      ? [...skills, inputValue.trim()]
      : skills;

    if (finalSkills.length === 0) {
      setError("Please add at least one skill.");
      return;
    }
    if (!background.trim()) {
      setError("Please fill in your academic background.");
      return;
    }

    setError(null);
    setLoading(true);
    try {
      await updateProfile(profileId, {
        current_skills: finalSkills,
        academic_background: background.trim(),
      });
      onComplete(finalSkills, background.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save profile.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-xl">
        <div className="bg-white/5 backdrop-blur-sm border border-white/10 rounded-2xl p-8 shadow-2xl">
          {/* Header */}
          <div className="mb-8">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-400 uppercase tracking-widest mb-3">
              <span className="inline-block w-2 h-2 rounded-full bg-indigo-400" />
              Step 2 of 2
            </div>
            <h1 className="text-2xl font-bold text-white">Complete your profile</h1>
            <p className="mt-2 text-sm text-slate-400">
              Your skills and background help us find the best-matched roles.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Skills chip input */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1.5">
                Skills
                <span className="ml-2 text-xs text-slate-500 font-normal">
                  Press Enter or comma to add each skill
                </span>
              </label>

              {/* Chip container + input combined */}
              <div
                className="min-h-[52px] w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10
                           focus-within:ring-2 focus-within:ring-indigo-500 focus-within:border-transparent
                           flex flex-wrap gap-2 items-start cursor-text"
                onClick={() => document.getElementById("skill-input")?.focus()}
              >
                {skills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium
                               bg-indigo-500/20 text-indigo-300 border border-indigo-500/30"
                  >
                    {skill}
                    <button
                      type="button"
                      onClick={() => removeSkill(skill)}
                      className="hover:text-white transition-colors ml-0.5"
                    >
                      ×
                    </button>
                  </span>
                ))}
                <input
                  id="skill-input"
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={handleSkillKeyDown}
                  onBlur={() => addSkill(inputValue)}
                  placeholder={skills.length === 0 ? "e.g. Python, React, SQL…" : ""}
                  className="flex-1 min-w-[120px] bg-transparent text-sm text-white placeholder-slate-500
                             focus:outline-none py-0.5"
                />
              </div>
            </div>

            {/* Academic background */}
            <div>
              <label
                htmlFor="background"
                className="block text-sm font-medium text-slate-300 mb-1.5"
              >
                Academic background
              </label>
              <textarea
                id="background"
                rows={3}
                value={background}
                onChange={(e) => setBackground(e.target.value)}
                placeholder="e.g. B.Tech in Computer Science, specialised in Machine Learning…"
                className="w-full px-4 py-2.5 rounded-lg bg-white/5 border border-white/10 text-white
                           placeholder-slate-500 text-sm resize-none
                           focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent
                           transition-all duration-150"
              />
            </div>

            {error && (
              <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-400">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500
                         text-white font-semibold text-sm
                         focus:outline-none focus:ring-2 focus:ring-indigo-500
                         disabled:opacity-50 disabled:cursor-not-allowed
                         transition-all duration-150 active:scale-[0.98]"
            >
              {loading ? "Saving…" : "Save & Find Matches →"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
