"use client";

import { useCurrentUser } from "@/contexts/CurrentUserContext";
import OnboardingForm from "@/components/OnboardingForm";

/**
 * IdentityGate — wraps the entire app.
 * Shows the OnboardingForm until a session is established, then renders children.
 * Also handles the initial localStorage hydration loading state to prevent
 * a flash of the onboarding form on refresh.
 */
export default function IdentityGate({
  children,
}: {
  children: React.ReactNode;
}) {
  const { session, loading } = useCurrentUser();

  // While reading from localStorage, show nothing to avoid form flash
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
