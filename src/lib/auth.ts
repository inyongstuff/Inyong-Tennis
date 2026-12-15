import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "./supabase/server";
import { isSupabaseConfigured } from "./supabase/env";
import { getDemoProfileByRole } from "./demo-store";
import type { UserProfile, UserRole } from "@/types/database";

export const DEMO_ROLE_COOKIE = "kasbulan_demo_role";

export interface AuthContext {
  configured: boolean;
  demoMode: boolean;
  userId: string | null;
  email: string | null;
  profile: UserProfile | null;
}

export async function getAuthContext(): Promise<AuthContext> {
  if (!isSupabaseConfigured()) {
    const cookieStore = await cookies();
    const roleCookie = cookieStore.get(DEMO_ROLE_COOKIE)?.value;
    if (roleCookie === "owner" || roleCookie === "admin") {
      const profile = getDemoProfileByRole(roleCookie as UserRole);
      return {
        configured: false,
        demoMode: true,
        userId: profile.id,
        email: profile.email,
        profile,
      };
    }
    return {
      configured: false,
      demoMode: true,
      userId: null,
      email: null,
      profile: null,
    };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return { configured: false, demoMode: false, userId: null, email: null, profile: null };
  }

  let user: { id: string; email?: string } | null = null;
  try {
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();
    user = authUser;
  } catch (error) {
    console.error("Supabase auth check failed", error);
    return {
      configured: true,
      demoMode: false,
      userId: null,
      email: null,
      profile: null,
    };
  }

  if (!user) {
    return { configured: true, demoMode: false, userId: null, email: null, profile: null };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  return {
    configured: true,
    demoMode: false,
    userId: user.id,
    email: user.email ?? null,
    profile: (profile as UserProfile | null) ?? null,
  };
}

export async function requireActiveStaff(): Promise<UserProfile> {
  const ctx = await getAuthContext();
  if (!ctx.userId || !ctx.profile || !ctx.profile.is_active) {
    redirect("/login");
  }
  return ctx.profile;
}

export async function requireOwner(): Promise<UserProfile> {
  const profile = await requireActiveStaff();
  if (profile.role !== "owner") {
    redirect("/katalog");
  }
  return profile;
}
