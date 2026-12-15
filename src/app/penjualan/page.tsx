import { requireActiveStaff } from "@/lib/auth";
import { getCatalogData, getNavBadges, getSalesData } from "@/lib/queries";
import { AppShell } from "@/components/AppShell";
import { SalesClient } from "@/components/SalesClient";

export const dynamic = "force-dynamic";

export default async function PenjualanPage() {
  const profile = await requireActiveStaff();
  const [{ products }, sales, badges] = await Promise.all([
    getCatalogData(profile.role),
    getSalesData(profile.role),
    getNavBadges(profile.role),
  ]);

  return (
    <AppShell
      profile={profile}
      lowStockCount={badges.lowStockCount}
      pendingRestockCount={badges.pendingRestockCount}
    >
      <SalesClient role={profile.role} products={products} initialSales={sales} />
    </AppShell>
  );
}
