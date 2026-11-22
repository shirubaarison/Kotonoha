import { LandingPage } from "@/components/LandingPage";
import { getSessionUser } from "@/lib/auth";

export default async function WelcomePage() {
  const user = await getSessionUser();
  return <LandingPage isSignedIn={Boolean(user)} />;
}
