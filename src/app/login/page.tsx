import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { LoginForm } from "@/components/LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const params = await searchParams;
  const ctx = await getAuthContext();

  if (ctx.userId && ctx.profile && ctx.profile.is_active) {
    redirect(ctx.profile.role === "owner" ? "/dashboard" : "/katalog");
  }

  let hasOwner = true;
  if (ctx.configured) {
    const supabase = await createServerSupabaseClient();
    if (supabase) {
      const { data } = await supabase.rpc("has_any_owner");
      hasOwner = Boolean(data);
    }
  }

  return (
    <LoginForm
      demoMode={ctx.demoMode}
      hasExistingOwner={hasOwner}
      authenticatedWithoutProfile={Boolean(ctx.userId && !ctx.profile)}
      inactiveProfile={Boolean(ctx.profile && !ctx.profile.is_active)}
      currentEmail={ctx.email}
      deviceLimitReached={params.reason === "device-limit"}
    />
  );
}
