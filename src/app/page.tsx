import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const ctx = await getAuthContext();
  if (!ctx.userId || !ctx.profile || !ctx.profile.is_active) {
    redirect("/login");
  }
  if (ctx.profile.role === "owner") {
    redirect("/dashboard");
  }
  redirect("/katalog");
}
