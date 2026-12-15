import { requireOwner } from "@/lib/auth";
import { getAllProfiles, getNavBadges } from "@/lib/queries";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { AppShell } from "@/components/AppShell";
import { UsersClient } from "@/components/UsersClient";

export const dynamic = "force-dynamic";

export default async function PenggunaPage() {
  const profile = await requireOwner();
  const [profiles, badges] = await Promise.all([
    getAllProfiles(),
    getNavBadges(profile.role),
  ]);

  const hasServiceKey =
    !isSupabaseConfigured() ||
    Boolean(
      process.env.SUPABASE_SERVICE_ROLE_KEY &&
        !process.env.SUPABASE_SERVICE_ROLE_KEY.includes("your-service-role")
    );

  return (
    <AppShell
      profile={profile}
      lowStockCount={badges.lowStockCount}
      pendingRestockCount={badges.pendingRestockCount}
    >
      <UsersClient
        currentOwnerId={profile.id}
        profiles={profiles}
        hasServiceKey={hasServiceKey}
      />
    </AppShell>
  );
}
