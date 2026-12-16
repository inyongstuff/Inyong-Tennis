"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  ArrowDownUp,
  Users,
  LogOut,
  Settings,
  Trophy,
  RefreshCw,
  RotateCcw,
  BarChart3,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import type { UserProfile } from "@/types/database";
import { createClient } from "@/lib/supabase/client";
import {
  loginDemoAction,
  endDeviceSessionAction,
  logoutDemoAction,
  resetDemoDataAction,
  updateDeviceSessionAction,
} from "@/app/actions";
import { ThemeToggle } from "./ThemeToggle";

const IDLE_TIMEOUT_MS = 15 * 60 * 1000;
const DEVICE_ID_STORAGE_KEY = "kasbulan_device_id";
const DEVICE_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface AppShellProps {
  profile: UserProfile;
  pendingRestockCount?: number;
  lowStockCount?: number;
  children: React.ReactNode;
}

export function AppShell({
  profile,
  pendingRestockCount = 0,
  lowStockCount = 0,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const isOwner = profile.role === "owner";
  const isDemoMode = profile.email.endsWith("@kasbulantennis.demo");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [deviceSessionVerified, setDeviceSessionVerified] = useState(isDemoMode);
  const [deviceSessionError, setDeviceSessionError] = useState(false);
  const [deviceSessionRetry, setDeviceSessionRetry] = useState(0);
  const logoutStartedRef = useRef(false);

  useEffect(() => {
    const saved = window.localStorage.getItem("kasbulan_sidebar_collapsed");
    setSidebarCollapsed(saved === "true");
  }, []);

  useEffect(() => {
    let id: string;
    try {
      const saved = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
      if (saved && DEVICE_ID_PATTERN.test(saved)) {
        id = saved;
      } else {
        id = window.crypto.randomUUID();
        window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, id);
      }
    } catch (error) {
      console.error("Gagal menyimpan ID perangkat", error);
      id = window.crypto.randomUUID();
    }
    setDeviceId(id);
  }, []);

  function toggleSidebar() {
    setSidebarCollapsed((current) => {
      const next = !current;
      window.localStorage.setItem("kasbulan_sidebar_collapsed", String(next));
      return next;
    });
  }

  const navItems = [
    ...(isOwner
      ? [
          {
            href: "/dashboard",
            label: "Dashboard",
            icon: LayoutDashboard,
            badge: 0,
          },
        ]
      : []),
    {
      href: "/katalog",
      label: "Katalog",
      icon: Package,
      badge: lowStockCount,
    },
    {
      href: "/penjualan",
      label: "Penjualan",
      icon: ShoppingCart,
      badge: 0,
    },
    {
      href: "/laporan",
      label: "Laporan",
      icon: BarChart3,
      badge: 0,
    },
    {
      href: "/restock",
      label: "Restock & Log",
      icon: ArrowDownUp,
      badge: isOwner ? pendingRestockCount : 0,
    },
    ...(isOwner
      ? [
          {
            href: "/pengguna",
            label: "Pengguna",
            icon: Users,
            badge: 0,
          },
        ]
      : []),
  ];

  const logout = useCallback(async (reason?: "device-limit") => {
    if (logoutStartedRef.current) return;
    logoutStartedRef.current = true;
    if (isDemoMode) {
      await logoutDemoAction();
      return;
    }
    if (deviceId) {
      try {
        await endDeviceSessionAction(deviceId);
      } catch (error) {
        console.error("Gagal mengakhiri sesi perangkat", error);
      }
    }
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {
      // Ignore if client env missing
    }
    router.replace(reason ? `/login?reason=${reason}` : "/login");
    router.refresh();
  }, [deviceId, isDemoMode, router]);

  const handleLogout = useCallback(() => logout(), [logout]);

  useEffect(() => {
    if (isDemoMode || !deviceId) return;
    const activeDeviceId = deviceId;
    let active = true;

    async function updateSession() {
      if (logoutStartedRef.current) return;
      try {
        const isAllowed = await updateDeviceSessionAction(activeDeviceId);
        if (!active) return;
        if (!isAllowed) {
          await logout("device-limit");
          return;
        }
        setDeviceSessionVerified(true);
        setDeviceSessionError(false);
      } catch (error) {
        console.error("Gagal memverifikasi sesi perangkat", error);
        if (active) setDeviceSessionError(true);
      }
    }

    void updateSession();
    const intervalId = window.setInterval(() => {
      void updateSession();
    }, 60_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [deviceId, deviceSessionRetry, isDemoMode, logout]);

  useEffect(() => {
    let lastActivity = Date.now();
    let timeoutId: ReturnType<typeof setTimeout>;
    let logoutStarted = false;

    function checkInactivity() {
      const remaining = lastActivity + IDLE_TIMEOUT_MS - Date.now();
      if (remaining <= 0) {
        logoutStarted = true;
        void handleLogout();
        return;
      }
      timeoutId = setTimeout(checkInactivity, remaining);
    }

    function recordActivity() {
      if (logoutStarted) return;
      const now = Date.now();
      if (now >= lastActivity + IDLE_TIMEOUT_MS) {
        checkInactivity();
        return;
      }
      lastActivity = now;
      clearTimeout(timeoutId);
      checkInactivity();
    }

    function checkAfterReturning() {
      if (!document.hidden) checkInactivity();
    }

    const activityEvents: Array<keyof WindowEventMap> = [
      "pointerdown",
      "pointermove",
      "keydown",
      "scroll",
      "touchstart",
      "wheel",
    ];

    activityEvents.forEach((event) =>
      window.addEventListener(event, recordActivity, { passive: true }),
    );
    window.addEventListener("focus", checkAfterReturning);
    document.addEventListener("visibilitychange", checkAfterReturning);
    checkInactivity();

    return () => {
      clearTimeout(timeoutId);
      window.removeEventListener("focus", checkAfterReturning);
      document.removeEventListener("visibilitychange", checkAfterReturning);
      activityEvents.forEach((event) =>
        window.removeEventListener(event, recordActivity),
      );
    };
  }, [handleLogout]);

  async function handleSwitchDemoRole() {
    await loginDemoAction(isOwner ? "admin" : "owner");
  }

  async function handleResetDemo() {
    if (!confirm("Reset seluruh data dummy kembali ke kondisi awal?")) return;
    await resetDemoDataAction();
    router.refresh();
  }

  if (!deviceSessionVerified) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-4">
        <div className="max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center shadow-sm">
          <h1 className="font-bold text-slate-900 dark:text-white">
            {deviceSessionError ? "Sesi perangkat belum terverifikasi" : "Memeriksa sesi perangkat..."}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            {deviceSessionError
              ? "Aplikasi belum dapat memverifikasi batas dua perangkat. Pastikan migrasi Supabase 005 dan 006 sudah dijalankan, lalu coba lagi."
              : "Akun hanya dapat digunakan pada maksimal dua perangkat sekaligus."}
          </p>
          {deviceSessionError && (
            <button
              type="button"
              onClick={() => {
                setDeviceSessionError(false);
                setDeviceSessionRetry((retry) => retry + 1);
              }}
              className="mt-4 rounded-lg bg-court-600 px-4 py-2 text-sm font-semibold text-white hover:bg-court-700"
            >
              Coba lagi
            </button>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="mt-4 ml-2 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200"
          >
            Keluar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-20 md:pb-0 md:flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex md:flex-col md:fixed md:inset-y-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 z-30 transition-[width] duration-200 ${
          sidebarCollapsed ? "md:w-20" : "md:w-64"
        }`}
      >
        <div
          className={`flex items-center justify-between gap-2 py-5 border-b border-slate-100 dark:border-slate-800 ${
            sidebarCollapsed ? "px-3" : "px-5"
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-court-600 text-white flex items-center justify-center shadow-sm">
              <Trophy className="h-5 w-5" />
            </div>
            {!sidebarCollapsed && (
              <div>
              <p className="font-bold text-slate-900 dark:text-white leading-tight">
                KasBulan Tennis
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Inventory · Sales · Finance
              </p>
              </div>
            )}
          </div>
          {!sidebarCollapsed && <ThemeToggle compact />}
        </div>

        <nav
          className={`flex-1 py-4 space-y-1 overflow-y-auto ${
            sidebarCollapsed ? "px-2" : "px-3"
          }`}
        >
          <button
            type="button"
            onClick={toggleSidebar}
            title={sidebarCollapsed ? "Buka sidebar" : "Perkecil sidebar"}
            className={`flex w-full items-center gap-3 rounded-xl py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white ${
              sidebarCollapsed ? "justify-center px-2" : "px-3"
            }`}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4 shrink-0" />
            ) : (
              <>
                <PanelLeftClose className="h-4 w-4 shrink-0" />
                <span>Perkecil</span>
              </>
            )}
          </button>

          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                title={sidebarCollapsed ? item.label : undefined}
                className={`flex items-center justify-between py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  sidebarCollapsed ? "px-2" : "px-3"
                } ${
                  active
                    ? "bg-court-50 dark:bg-court-900/40 text-court-700 dark:text-court-300 border border-court-100 dark:border-court-800"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4" />
                  {!sidebarCollapsed && item.label}
                </span>
                {!sidebarCollapsed && item.badge > 0 && (
                  <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div
          className={`border-t border-slate-100 dark:border-slate-800 space-y-3 ${
            sidebarCollapsed ? "p-2" : "p-4"
          }`}
        >
          {!sidebarCollapsed && (
            <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-800/80 rounded-xl px-3 py-2.5">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {profile.full_name}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {profile.email}
              </p>
              </div>
            <span
              className={`ml-2 px-2 py-0.5 text-[11px] font-bold uppercase rounded-md ${
                isOwner
                  ? "bg-court-100 dark:bg-court-900/60 text-court-700 dark:text-court-300"
                  : "bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300"
              }`}
            >
              {profile.role}
            </span>
          </div>
          )}

          <div className="flex flex-col gap-2">
            {isOwner && (
              <Link
                href="/setup"
                title={sidebarCollapsed ? "Setup" : undefined}
                className={`flex w-full items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 ${
                  sidebarCollapsed ? "justify-center" : "justify-start"
                }`}
              >
                <Settings className="h-3.5 w-3.5" />
                {!sidebarCollapsed && "Setup"}
              </Link>
            )}
            <button
              type="button"
              onClick={handleLogout}
              title={sidebarCollapsed ? "Keluar" : undefined}
              className={`flex w-full items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg border border-rose-200 dark:border-rose-900 ${
                sidebarCollapsed ? "justify-center" : "justify-start"
              }`}
            >
              <LogOut className="h-3.5 w-3.5" />
              {!sidebarCollapsed && "Keluar"}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="md:hidden sticky top-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-court-600 text-white flex items-center justify-center">
            <Trophy className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-white leading-none">
              KasBulan Tennis
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {profile.full_name} ·{" "}
              <span className="font-semibold uppercase">{profile.role}</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <ThemeToggle compact />
          <button
            type="button"
            onClick={handleLogout}
            className="p-2 text-slate-500 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50"
            title="Keluar"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 transition-[padding] duration-200 ${
          sidebarCollapsed ? "md:pl-20" : "md:pl-64"
        }`}
      >
        {isDemoMode && (
          <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900/60 px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
            <span>
              <strong>Mode Database Dummy:</strong> Data tersimpan lokal di{" "}
              <code className="px-1 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60">
                .demo-db.json
              </code>
              .
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSwitchDemoRole}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-slate-800 font-semibold"
              >
                <RefreshCw className="h-3 w-3" />
                Ganti ke {isOwner ? "Admin" : "Owner"}
              </button>
              <button
                type="button"
                onClick={handleResetDemo}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-slate-800 font-semibold"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Dummy
              </button>
            </div>
          </div>
        )}
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 z-30 flex items-center justify-around px-1 py-1.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg text-[11px] font-medium ${
                active
                  ? "text-court-700 dark:text-court-400"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="truncate max-w-[70px]">{item.label}</span>
              {item.badge > 0 && (
                <span className="absolute -top-0.5 right-1 px-1.5 min-w-[16px] text-center text-[10px] font-bold rounded-full bg-amber-500 text-white">
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
