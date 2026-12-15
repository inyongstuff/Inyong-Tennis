import { requireActiveStaff } from "@/lib/auth";
import { getNavBadges, getSalesData } from "@/lib/queries";
import { AppShell } from "@/components/AppShell";
import { ReportsClient } from "@/components/ReportsClient";

export const dynamic = "force-dynamic";

export default async function LaporanPage() {
  const profile = await requireActiveStaff();
  const [sales, badges] = await Promise.all([getSalesData(profile.role), getNavBadges(profile.role)]);
  return <AppShell profile={profile} lowStockCount={badges.lowStockCount} pendingRestockCount={badges.pendingRestockCount}><ReportsClient role={profile.role} sales={sales} /></AppShell>;
}
