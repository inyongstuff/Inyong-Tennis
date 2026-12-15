import { requireActiveStaff } from "@/lib/auth";
import {
  getCatalogData,
  getNavBadges,
  getRestockAndMovementData,
} from "@/lib/queries";
import { AppShell } from "@/components/AppShell";
import { RestockClient } from "@/components/RestockClient";

export const dynamic = "force-dynamic";

export default async function RestockPage() {
  const profile = await requireActiveStaff();
  const [{ categories, brands, products }, { requests, movements }, badges] = await Promise.all([
    getCatalogData(profile.role),
    getRestockAndMovementData(profile.role),
    getNavBadges(profile.role),
  ]);

  return (
    <AppShell
      profile={profile}
      lowStockCount={badges.lowStockCount}
      pendingRestockCount={badges.pendingRestockCount}
    >
      <RestockClient
        role={profile.role}
        categories={categories}
        brands={brands}
        products={products}
        requests={requests}
        movements={movements}
      />
    </AppShell>
  );
}
