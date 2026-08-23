"use client";

import { useCurrentUser } from "@/contexts/CurrentUserContext";
import OnboardingForm from "@/components/OnboardingForm";

/**
 * IdentityGate — wraps the entire app.
 * Shows a spinner during hydration (localStorage read + profile fetch), the
 * OnboardingForm if no session exists, otherwise renders children.
 *
 * Phase 5: hydration now also fetches the profile, so this component never
 * renders children until we know whether skills are populated.
 */
export default function IdentityGate({
  children,
}: {
  children: React.ReactNode;
}) {
  const { session, loading } = useCurrentUser();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900">
        <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!session) {
    return <OnboardingForm />;
  }

  return <>{children}</>;
}
