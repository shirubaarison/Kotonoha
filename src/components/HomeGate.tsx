"use client";

import { DashboardHome } from "./DashboardHome";
import { LandingPage } from "./LandingPage";
import { useUser } from "./UserProvider";

export function HomeGate({ initialSignedIn }: { initialSignedIn: boolean }) {
  const { user, loading } = useUser();
  const isSignedIn = Boolean(user) || (loading && initialSignedIn);
  return isSignedIn ? <DashboardHome /> : <LandingPage isSignedIn={false} />;
}
