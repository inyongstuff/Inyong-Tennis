import { requireActiveStaff } from "@/lib/auth";
import { getCatalogData, getNavBadges } from "@/lib/queries";
import { AppShell } from "@/components/AppShell";
import { CatalogClient } from "@/components/CatalogClient";

export const dynamic = "force-dynamic";

export default async function KatalogPage() {
  const profile = await requireActiveStaff();
  const [{ categories, brands, products }, badges] = await Promise.all([
    getCatalogData(profile.role),
    getNavBadges(profile.role),
  ]);

  return (
    <AppShell
      profile={profile}
      lowStockCount={badges.lowStockCount}
      pendingRestockCount={badges.pendingRestockCount}
    >
      <CatalogClient
        role={profile.role}
        initialCategories={categories}
        initialBrands={brands}
        initialProducts={products}
      />
    </AppShell>
  );
}
