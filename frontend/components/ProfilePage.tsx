"use client";

import { useState, useCallback } from "react";
import { useCurrentUser } from "@/contexts/CurrentUserContext";
import ProfileCompletionForm from "@/components/ProfileCompletionForm";
import { updateAppearance } from "@/lib/api";

// ─── Asset constants ──────────────────────────────────────────────────────────

const AVATAR_PRESETS = ["pfp1.jpg","pfp2.jpg","pfp3.jpg","pfp4.jpg","pfp5.jpg","pfp6.jpg","pfp7.jpg"] as const;
const BANNER_PRESETS = ["blue-gothic.webp","king-spades.jpeg","loves-money.jpeg","moonlit-cat.jpeg","purple-stars.webp","rich-asf.jpeg","sleepy-cat-4.jpeg"] as const;
const DEFAULT_AVATAR = "pfp1.jpg";
const DEFAULT_BANNER = "blue-gothic.webp";

function avatarSrc(id: string | null | undefined) { return `/avatars/${id ?? DEFAULT_AVATAR}`; }
function bannerSrc(id: string | null | undefined) { return `/banners/${id ?? DEFAULT_BANNER}`; }

// ─── Chip colours ─────────────────────────────────────────────────────────────

const CHIP_COLOURS = [
  { bg:"bg-indigo-500/20", text:"text-indigo-300", border:"border-indigo-500/30", dot:"bg-indigo-400" },
  { bg:"bg-violet-500/20", text:"text-violet-300", border:"border-violet-500/30", dot:"bg-violet-400" },
  { bg:"bg-sky-500/20",    text:"text-sky-300",    border:"border-sky-500/30",    dot:"bg-sky-400"    },
  { bg:"bg-emerald-500/20",text:"text-emerald-300",border:"border-emerald-500/30",dot:"bg-emerald-400"},
  { bg:"bg-amber-500/20",  text:"text-amber-300",  border:"border-amber-500/30",  dot:"bg-amber-400"  },
  { bg:"bg-rose-500/20",   text:"text-rose-300",   border:"border-rose-500/30",   dot:"bg-rose-400"   },
  { bg:"bg-cyan-500/20",   text:"text-cyan-300",   border:"border-cyan-500/30",   dot:"bg-cyan-400"   },
];
function chipColour(idx: number) { return CHIP_COLOURS[idx % CHIP_COLOURS.length]; }

// ─── Shared components ────────────────────────────────────────────────────────

function SectionCard({ children }: { children: React.ReactNode }) {
  return <div className="bg-[#12121f] border border-white/8 rounded-2xl overflow-hidden">{children}</div>;
}

function CardHeader({ icon, title, action }: { icon: React.ReactNode; title: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between px-6 py-4 border-b border-white/5">
      <div className="flex items-center gap-2.5">
        <span className="text-emerald-400">{icon}</span>
        <h3 className="text-base font-semibold text-emerald-400">{title}</h3>
      </div>
      {action}
    </div>
  );
}

function AccountRow({ icon, label, value, mono = false }: { icon: React.ReactNode; label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center gap-4 px-6 py-3.5 border-b border-white/5 last:border-0">
      <span className="text-slate-500 w-5 flex-shrink-0">{icon}</span>
      <span className="text-slate-400 text-sm w-28 flex-shrink-0">{label}</span>
      <span className={`text-slate-200 text-sm break-all ${mono ? "font-mono text-xs" : ""}`}>{value}</span>
    </div>
  );
}

// ─── Picker modal ─────────────────────────────────────────────────────────────

function PickerModal({ title, items, basePath, currentId, onSelect, onClose, saving }: {
  title: string; items: readonly string[]; basePath: string;
  currentId: string | null | undefined; onSelect: (id: string) => void;
  onClose: () => void; saving: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(4px)" }}
      onClick={onClose}>
      <div className="bg-[#12121f] border border-white/10 rounded-2xl p-6 w-full max-w-md shadow-2xl"
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-5">
          <h4 className="text-white font-semibold text-base">{title}</h4>
          <button onClick={onClose} className="text-slate-500 hover:text-white transition-colors text-xl leading-none">×</button>
        </div>
        {saving ? (
          <div className="flex items-center justify-center py-8 gap-2 text-slate-400 text-sm">
            <span className="w-4 h-4 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
            Saving…
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-3">
            {items.map(filename => {
              const selected = (currentId ?? items[0]) === filename;
              return (
                <button key={filename} onClick={() => onSelect(filename)}
                  className={`relative rounded-xl overflow-hidden aspect-square border-2 transition-all duration-150
                    ${selected ? "border-indigo-500 ring-2 ring-indigo-500/40" : "border-white/10 hover:border-white/30"}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`${basePath}${filename}`} alt={filename} className="w-full h-full object-cover" />
                  {selected && (
                    <span className="absolute top-1.5 right-1.5 w-5 h-5 bg-indigo-500 rounded-full flex items-center justify-center text-white text-xs">✓</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Icons ────────────────────────────────────────────────────────────────────

const CameraIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
    <circle cx="12" cy="13" r="4"/>
  </svg>
);

const EditIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
  </svg>
);

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function ProfilePage() {
  const { session, profile, refreshProfile, updateSession } = useCurrentUser();
  const [editingProfile, setEditingProfile] = useState(false);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [bannerPickerOpen, setBannerPickerOpen] = useState(false);
  const [appearanceSaving, setAppearanceSaving] = useState(false);

  const handleSave = useCallback(async (skills: string[], background: string) => {
    await refreshProfile();
    setEditingProfile(false);
    void skills; void background;
  }, [refreshProfile]);

  const handleSelectAvatar = useCallback(async (avatarId: string) => {
    if (!session) return;
    setAppearanceSaving(true);
    try {
      const updated = await updateAppearance(session.user_id, { avatar_id: avatarId });
      updateSession({ avatar_id: updated.avatar_id });
    } finally { setAppearanceSaving(false); setAvatarPickerOpen(false); }
  }, [session, updateSession]);

  const handleSelectBanner = useCallback(async (bannerId: string) => {
    if (!session) return;
    setAppearanceSaving(true);
    try {
      const updated = await updateAppearance(session.user_id, { banner_id: bannerId });
      updateSession({ banner_id: updated.banner_id });
    } finally { setAppearanceSaving(false); setBannerPickerOpen(false); }
  }, [session, updateSession]);

  if (!session || !profile) return null;

  // Edit mode
  if (editingProfile) {
    return (
      <div className="space-y-4 py-6">
        <button onClick={() => setEditingProfile(false)}
          className="text-xs text-slate-500 hover:text-white transition-colors duration-150">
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

  // ─────────────────────────────────────────────────────────────────────────
  //  Layout geometry (all sizes in rem, parent has px-4 = 1rem each side):
  //
  //  Banner: -mx-4 breaks out of the parent px-4, so it spans the full
  //          max-w-2xl container edge-to-edge.
  //
  //  Avatar: absolute, anchored to the banner's bottom-0.
  //          translate-y-1/2 shifts it DOWN by half its height (48px for w-24).
  //          Result: top 48 px sit ON the banner, bottom 48 px sit BELOW it.
  //          left-5 (1.25 rem) from banner left = 1.25 rem − 1 rem (px-4) = 0.25 rem
  //          from the content-area left edge — effectively flush.
  //
  //  Name row: sibling to the banner div, in normal flow (no negative margin).
  //            Height = h-12 (48 px) = exactly the avatar's lower half.
  //            Left spacer = w-28 (7 rem = 112 px) ≈ avatar-right-edge (100 px) + gap.
  //            This puts Name/ID visually beside the lower half of the avatar.
  // ─────────────────────────────────────────────────────────────────────────

  return (
    <>
      {/* ── BANNER + AVATAR ─────────────────────────────────────────────── */}
      {/*
        Negative margin trick: -mx-4 cancels the parent's px-4 so the banner
        spans the full container width. The div is `relative` so the avatar
        can be absolutely positioned against it.
        NOTE: must NOT have overflow-hidden here — that would clip the avatar
        that sticks out below.
      */}
      <div className="relative -mx-4">
        {/* Inner clip wrapper — contains only the image */}
        <div className="h-44 sm:h-52 overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={bannerSrc(session.banner_id)}
            alt="Profile banner"
            className="w-full h-full object-cover"
          />
          {/* Bottom fade */}
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-black/40 pointer-events-none" />
        </div>

        {/* Change Banner button — sits above the clip div via absolute */}
        <button
          onClick={() => setBannerPickerOpen(true)}
          className="absolute bottom-0 right-3 mb-3 flex items-center gap-1.5 px-3 py-1.5 rounded-lg
                     bg-black/50 hover:bg-black/70 backdrop-blur-sm text-white text-xs font-medium
                     border border-white/10 transition-all duration-150 z-10"
        >
          <CameraIcon />
          Change Banner
        </button>

        {/*
          Avatar:
          - absolute bottom-0 → bottom edge of THIS div = bottom of banner image
          - translate-y-1/2  → shifts the avatar DOWN by 50% of its own height (48 px)
          - So: avatar center sits on the banner bottom edge
                top half (48 px) = over the banner
                bottom half (48 px) = below the banner  ✓
        */}
        <div className="absolute bottom-0 left-5 translate-y-1/2 z-20">
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={avatarSrc(session.avatar_id)}
              alt="Profile avatar"
              className="w-24 h-24 rounded-full border-4 border-[#0d0d1a] object-cover shadow-2xl"
            />
            <button
              onClick={() => setAvatarPickerOpen(true)}
              title="Change avatar"
              className="absolute bottom-0.5 right-0.5 w-7 h-7 rounded-full bg-indigo-600
                         hover:bg-indigo-500 flex items-center justify-center
                         border-2 border-[#0d0d1a] transition-all duration-150 shadow-lg"
            >
              <CameraIcon />
            </button>
          </div>
        </div>
      </div>

      {/*
        ── NAME / PROFILE-ID / EDIT ROW ────────────────────────────────────
        This row is in normal flow, directly below the banner div.
        h-12 = 48 px = the avatar's lower half height.
        items-center vertically centres Name+ID within those 48 px,
        so the text aligns with the midpoint of the avatar's lower half.

        Left spacer (w-28 = 112 px) clears the avatar:
          avatar left offset from content-area ≈ 0.25 rem (~4 px, tiny)
          avatar width = 6 rem (96 px)
          gap ≈ 12 px
          total ≈ 112 px = w-28  ✓
      *)
      */}
      <div className="flex items-center h-12 gap-3">
        {/* Spacer that "reserves" the space occupied by the avatar */}
        <div className="w-28 flex-shrink-0" />

        {/* Name + Profile ID */}
        <div className="flex-1 min-w-0">
          <h2 className="text-lg font-bold text-white leading-tight truncate">
            {session.name ?? "—"}
          </h2>
          <p className="text-xs text-slate-500 font-mono truncate">
            Profile ID: {session.profile_id}
          </p>
        </div>

        {/* Edit Profile button */}
        <button
          onClick={() => setEditingProfile(true)}
          className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl
                     border border-white/15 hover:border-indigo-500/60 text-xs text-slate-300
                     hover:text-white bg-white/5 hover:bg-indigo-500/10 transition-all duration-150"
        >
          <EditIcon />
          Edit Profile
        </button>
      </div>

      {/* ── CARDS ────────────────────────────────────────────────────────── */}
      <div className="space-y-4 mt-5">

        {/* Account Details */}
        <SectionCard>
          <CardHeader title="Account Details" icon={
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/>
              <rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>
            </svg>
          }/>
          <AccountRow label="Name" value={session.name ?? "—"} icon={
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
            </svg>
          }/>
          <AccountRow label="Profile ID" value={session.profile_id} mono icon={
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/>
            </svg>
          }/>
          <AccountRow label="Email ID" value={session.email} icon={
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
              <polyline points="22,6 12,13 2,6"/>
            </svg>
          }/>
        </SectionCard>

        {/* Skills */}
        <SectionCard>
          <CardHeader
            title="Skills"
            icon={
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
              </svg>
            }
            action={
              <button onClick={() => setEditingProfile(true)}
                className="flex items-center gap-1 text-xs text-slate-400 hover:text-white transition-colors">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                </svg>
                Add Skill
              </button>
            }
          />
          <div className="px-6 py-5">
            {profile.current_skills.length === 0 ? (
              <p className="text-sm text-slate-500 italic">No skills added yet.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {profile.current_skills.map((skill, idx) => {
                  const c = chipColour(idx);
                  return (
                    <span key={skill}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium ${c.bg} ${c.text} border ${c.border}`}>
                      <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${c.dot}`} />
                      {skill}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </SectionCard>

        {/* Academic Background */}
        <SectionCard>
          <CardHeader
            title="Academic Background"
            icon={
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M22 10v6M2 10l10-5 10 5-10 5z"/>
                <path d="M6 12v5c3 3 9 3 12 0v-5"/>
              </svg>
            }
            action={
              <button onClick={() => setEditingProfile(true)}
                className="flex items-center gap-1 text-xs text-slate-400 hover:text-white transition-colors">
                <EditIcon />
                Edit
              </button>
            }
          />
          <div className="px-6 py-5">
            {profile.academic_background ? (
              <p className="text-sm text-slate-300 leading-relaxed">{profile.academic_background}</p>
            ) : (
              <p className="text-sm text-slate-500 italic">No background added yet.</p>
            )}
          </div>
        </SectionCard>

        {/* Immutability note */}
        <div className="rounded-xl bg-white/3 border border-white/5 px-5 py-3">
          <p className="text-xs text-slate-500 leading-relaxed">
            <span className="font-medium text-slate-400">Note:</span> editing your skills
            does not retroactively change past gap analyses. Each history entry is a
            frozen snapshot of your profile at the time the analysis was run.
          </p>
        </div>
      </div>

      {/* ── Pickers ──────────────────────────────────────────────────────── */}
      {avatarPickerOpen && (
        <PickerModal title="Choose Avatar" items={AVATAR_PRESETS} basePath="/avatars/"
          currentId={session.avatar_id} onSelect={handleSelectAvatar}
          onClose={() => setAvatarPickerOpen(false)} saving={appearanceSaving} />
      )}
      {bannerPickerOpen && (
        <PickerModal title="Choose Banner" items={BANNER_PRESETS} basePath="/banners/"
          currentId={session.banner_id} onSelect={handleSelectBanner}
          onClose={() => setBannerPickerOpen(false)} saving={appearanceSaving} />
      )}
    </>
  );
}
