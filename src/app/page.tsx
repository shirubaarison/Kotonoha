import { HomeGate } from "@/components/HomeGate";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser();
  return <HomeGate initialSignedIn={Boolean(user)} />;
}
