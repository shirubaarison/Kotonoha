import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { getSessionUser, isGoogleOAuthConfigured } from "@/lib/auth";
import { sanitizeRedirectPath } from "@/lib/security";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const nextPath = sanitizeRedirectPath(params.next, "/");

  const user = await getSessionUser();
  if (user) {
    redirect(nextPath);
  }

  return (
    <AuthForm
      googleOAuthEnabled={isGoogleOAuthConfigured()}
      nextPath={nextPath}
    />
  );
}
