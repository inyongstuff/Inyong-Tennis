"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Trophy,
  Lock,
  Mail,
  User,
  Loader2,
  AlertCircle,
  ShieldCheck,
  UserCheck,
  Database,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  loginDemoAction,
  registerDeviceSessionAction,
} from "@/app/actions";
import { getDeviceId } from "@/lib/device-id";
import { ThemeToggle } from "./ThemeToggle";

interface LoginFormProps {
  demoMode?: boolean;
  hasExistingOwner: boolean;
  authenticatedWithoutProfile: boolean;
  inactiveProfile: boolean;
  currentEmail: string | null;
}

export function LoginForm({
  demoMode = false,
  hasExistingOwner,
  authenticatedWithoutProfile,
  inactiveProfile,
  currentEmail,
}: LoginFormProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "bootstrap">(
    !hasExistingOwner ? "bootstrap" : "login"
  );
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState(currentEmail ?? "");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [demoLoadingRole, setDemoLoadingRole] = useState<"owner" | "admin" | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function registerCurrentDevice(supabase: ReturnType<typeof createClient>) {
    try {
      const registered = await registerDeviceSessionAction(getDeviceId());
      if (!registered) {
        throw new Error("Akun tidak dapat didaftarkan sebagai perangkat aktif.");
      }
    } catch (error) {
      try {
        const { error: signOutError } = await supabase.auth.signOut();
        if (signOutError) {
          console.error("Gagal membatalkan login setelah sesi perangkat gagal", signOutError);
        }
      } catch (signOutError) {
        console.error("Gagal membatalkan login setelah sesi perangkat gagal", signOutError);
      }
      throw error;
    }
  }

  async function handleDemoLogin(role: "owner" | "admin") {
    setDemoLoadingRole(role);
    await loginDemoAction(role);
  }

  if (demoMode) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center px-4 py-10 relative">
        <div className="absolute top-4 right-4">
          <ThemeToggle />
        </div>
        <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 sm:p-8 space-y-6">
          <div className="flex flex-col items-center text-center">
            <div className="h-12 w-12 rounded-2xl bg-court-600 text-white flex items-center justify-center shadow-sm">
              <Trophy className="h-6 w-6" />
            </div>
            <span className="mt-3 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-[11px] font-bold uppercase tracking-wide">
              Mode Database Dummy Lokal
            </span>
            <h1 className="mt-2 text-xl font-bold text-slate-900 dark:text-white">
              KasBulan Tennis
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Sudah terisi 20+ item contoh dari catatan Stock Opname Anda. Pilih peran untuk mencoba:
            </p>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              disabled={demoLoadingRole !== null}
              onClick={() => handleDemoLogin("owner")}
              className="w-full p-4 rounded-2xl border-2 border-court-600 bg-court-50/60 dark:bg-court-950/40 hover:bg-court-50 dark:hover:bg-court-900/40 text-left transition-colors flex items-start gap-3.5"
            >
              <div className="h-10 w-10 rounded-xl bg-court-600 text-white flex items-center justify-center shrink-0">
                {demoLoadingRole === "owner" ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <ShieldCheck className="h-5 w-5" />
                )}
              </div>
              <div>
                <p className="font-bold text-slate-900 dark:text-white text-sm">
                  Masuk sebagai Owner (Akses Penuh)
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  Lihat Dashboard Ekspektasi Uang, harga modal WAC, profit, import Notes, dan konfirmasi restock.
                </p>
              </div>
            </button>

            <button
              type="button"
              disabled={demoLoadingRole !== null}
              onClick={() => handleDemoLogin("admin")}
              className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 hover:bg-slate-50 dark:hover:bg-slate-800 text-left transition-colors flex items-start gap-3.5"
            >
              <div className="h-10 w-10 rounded-xl bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                {demoLoadingRole === "admin" ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <UserCheck className="h-5 w-5" />
                )}
              </div>
              <div>
                <p className="font-bold text-slate-900 dark:text-white text-sm">
                  Masuk sebagai Admin Toko
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  Cek stok & harga jual, catat penjualan, dan ajukan barang masuk — tanpa melihat harga modal & profit.
                </p>
              </div>
            </button>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Siap pakai database asli?</span>
            <Link
              href="/setup"
              className="inline-flex items-center gap-1 font-semibold text-court-700 dark:text-court-400 hover:underline"
            >
              <Database className="h-3.5 w-3.5" />
              Panduan Setup Supabase
            </Link>
          </div>
        </div>
      </div>
    );
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInErr) throw signInErr;

      if (!hasExistingOwner) {
        const { data: ownerExists } = await supabase.rpc("has_any_owner");
        if (!ownerExists) {
          await supabase.rpc("rpc_bootstrap_first_owner", {
            p_full_name: fullName.trim() || "Owner",
          });
        }
      }

      await registerCurrentDevice(supabase);

      router.push("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal masuk. Periksa email & password.");
    } finally {
      setLoading(false);
    }
  }

  async function handleBootstrapOwner(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const supabase = createClient();

      if (authenticatedWithoutProfile) {
        const { error: bootErr } = await supabase.rpc("rpc_bootstrap_first_owner", {
          p_full_name: fullName.trim() || "Owner",
        });
        if (bootErr) throw bootErr;
        await registerCurrentDevice(supabase);
        router.push("/dashboard");
        router.refresh();
        return;
      }

      const { data, error: signUpErr } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });
      if (signUpErr) throw signUpErr;

      if (data.session) {
        const { error: bootErr } = await supabase.rpc("rpc_bootstrap_first_owner", {
          p_full_name: fullName.trim() || "Owner",
        });
        if (bootErr) throw bootErr;
        await registerCurrentDevice(supabase);
        router.push("/dashboard");
        router.refresh();
      } else {
        setInfo(
          "Akun berhasil dibuat! Silakan cek email Anda untuk konfirmasi lalu login kembali agar akun aktif sebagai Owner."
        );
        setMode("login");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mendaftarkan Owner pertama.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center px-4 py-10 relative">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 sm:p-8 space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="h-12 w-12 rounded-2xl bg-court-600 text-white flex items-center justify-center shadow-sm">
            <Trophy className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">
            KasBulan Tennis
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {mode === "bootstrap"
              ? "Daftarkan akun Owner pertama untuk mulai memakai aplikasi"
              : "Masuk sebagai Owner atau Admin Toko"}
          </p>
        </div>

        {inactiveProfile && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Akun dinonaktifkan oleh Owner.</p>
              <button
                type="button"
                onClick={handleSignOut}
                className="underline font-medium mt-1"
              >
                Ganti akun lain
              </button>
            </div>
          </div>
        )}

        {authenticatedWithoutProfile && hasExistingOwner && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p>
                Akun <strong>{currentEmail}</strong> belum terdaftar sebagai staf aktif. Minta Owner menambahkan Anda.
              </p>
              <button
                type="button"
                onClick={handleSignOut}
                className="underline font-medium mt-1"
              >
                Keluar
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {info && (
          <div className="p-3 rounded-xl bg-court-50 dark:bg-court-950/50 border border-court-200 dark:border-court-900 text-xs text-court-800 dark:text-court-300">
            {info}
          </div>
        )}

        <form
          onSubmit={mode === "bootstrap" ? handleBootstrapOwner : handleLogin}
          className="space-y-4"
        >
          {mode === "bootstrap" && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Nama Lengkap Owner
              </label>
              <div className="relative">
                <User className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Misal: Albana"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-court-500"
                />
              </div>
            </div>
          )}

          {!authenticatedWithoutProfile && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Email
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@tokotennis.com"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-court-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-court-500"
                  />
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-court-600 hover:bg-court-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === "bootstrap"
              ? "Buat Akun Owner Pertama"
              : "Masuk ke Aplikasi"}
          </button>
        </form>

        {!hasExistingOwner && (
          <div className="text-center pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setMode(mode === "bootstrap" ? "login" : "bootstrap")}
              className="text-xs font-medium text-court-700 dark:text-court-400 hover:underline"
            >
              {mode === "bootstrap"
                ? "Sudah punya akun? Masuk di sini"
                : "Belum ada Owner? Daftar sebagai Owner pertama"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
