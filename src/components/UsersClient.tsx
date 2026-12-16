"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { UserPlus, Shield, Loader2, AlertTriangle } from "lucide-react";
import type { UserProfile } from "@/types/database";
import { formatDateShort } from "@/lib/format";
import {
  createStaffUserAction,
  getActiveDeviceCountsAction,
  toggleUserActiveAction,
} from "@/app/actions";

interface UsersClientProps {
  currentOwnerId: string;
  profiles: UserProfile[];
  hasServiceKey: boolean;
  activeDeviceCounts: Record<string, number>;
  deviceTrackingAvailable: boolean;
}

export function UsersClient({
  currentOwnerId,
  profiles,
  hasServiceKey,
  activeDeviceCounts: initialActiveDeviceCounts,
  deviceTrackingAvailable,
}: UsersClientProps) {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"admin" | "owner">("admin");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [activeDeviceCounts, setActiveDeviceCounts] = useState(
    initialActiveDeviceCounts,
  );
  const [deviceCountError, setDeviceCountError] = useState<string | null>(null);

  useEffect(() => {
    setActiveDeviceCounts(initialActiveDeviceCounts);
  }, [initialActiveDeviceCounts]);

  useEffect(() => {
    if (!deviceTrackingAvailable) return;

    let disposed = false;
    async function refreshDeviceCounts() {
      try {
        const counts = await getActiveDeviceCountsAction();
        if (!disposed) {
          setActiveDeviceCounts(counts);
          setDeviceCountError(null);
        }
      } catch (err) {
        if (!disposed) {
          setDeviceCountError(
            err instanceof Error ? err.message : "Gagal memperbarui jumlah perangkat",
          );
        }
      }
    }

    const initialRefresh = window.setTimeout(() => {
      void refreshDeviceCounts();
    }, 2_000);
    const intervalId = window.setInterval(() => {
      void refreshDeviceCounts();
    }, 15_000);

    return () => {
      disposed = true;
      window.clearTimeout(initialRefresh);
      window.clearInterval(intervalId);
    };
  }, [deviceTrackingAvailable]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setCreating(true);
    try {
      await createStaffUserAction({ fullName, email, password, role });
      setSuccess(`Akun ${role.toUpperCase()} untuk ${fullName} berhasil dibuat!`);
      setFullName("");
      setEmail("");
      setPassword("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat akun");
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleActive(userId: string, nextActive: boolean) {
    try {
      await toggleUserActiveAction(userId, nextActive);
      router.refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal mengubah status akun");
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Kelola Pengguna & Akses
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Buat akun untuk Admin/Karyawan. Admin hanya dapat melihat stok & harga jual tanpa mengakses harga modal atau profit.
        </p>
      </div>

      {deviceTrackingAvailable ? (
        <div className="rounded-xl border border-sky-200 dark:border-sky-900 bg-sky-50 dark:bg-sky-950/30 px-4 py-3 text-xs text-sky-800 dark:text-sky-300">
          Perangkat online dihitung per browser dan diperbarui otomatis. Perangkat
          dianggap offline setelah tidak mengirim heartbeat selama 2 menit.
          {deviceCountError && (
            <p className="mt-1 text-rose-700 dark:text-rose-300">
              Gagal memperbarui jumlah perangkat: {deviceCountError}
            </p>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
          Informasi perangkat online hanya tersedia saat aplikasi terhubung ke
          Supabase; Mode Demo tidak melacak sesi lintas perangkat.
        </div>
      )}

      {!hasServiceKey && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 flex items-start gap-3 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi</p>
            <p className="mt-0.5">
              Isi <code>SUPABASE_SERVICE_ROLE_KEY</code> di <code>.env.local</code> atau Vercel Environment Variables agar Owner dapat langsung membuat akun Admin dari halaman ini.
            </p>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm h-fit space-y-4">
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-court-600 dark:text-court-400" />
            <h2 className="font-bold text-slate-900 dark:text-white">Tambah Akun Staf</h2>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}
          {success && (
            <div className="p-3 rounded-xl bg-court-50 dark:bg-court-950/50 border border-court-200 dark:border-court-900 text-xs text-court-800 dark:text-court-300">
              {success}
            </div>
          )}

          <form onSubmit={handleCreateUser} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nama Lengkap
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Misal: Admin Toko"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Email Login
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@tokotennis.com"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Password Awal
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Role Akses
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as "admin" | "owner")}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                <option value="admin">Admin (Stok, Penjualan & Ajukan Restock)</option>
                <option value="owner">Owner (Akses Penuh termasuk Modal & Profit)</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={creating || !hasServiceKey}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-court-600 hover:bg-court-700 text-white text-sm font-semibold disabled:opacity-50"
            >
              {creating && <Loader2 className="h-4 w-4 animate-spin" />}
              Buat Akun
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-slate-600 dark:text-slate-400" />
            <h2 className="font-bold text-slate-900 dark:text-white">
              Daftar Pengguna ({profiles.length})
            </h2>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {profiles.map((u) => (
              <div
                key={u.id}
                className="py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-slate-900 dark:text-white">
                      {u.full_name}
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${
                        u.role === "owner"
                          ? "bg-court-100 dark:bg-court-900/50 text-court-700 dark:text-court-300"
                          : "bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300"
                      }`}
                    >
                      {u.role}
                    </span>
                    {!u.is_active && (
                      <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300">
                        Nonaktif
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {u.email} · Bergabung {formatDateShort(u.created_at)}
                  </p>
                  {(u.role === "owner" || u.role === "admin") && (
                    <p className="mt-1 text-xs font-medium text-court-700 dark:text-court-400">
                      {deviceTrackingAvailable
                        ? `${activeDeviceCounts[u.id] ?? 0} perangkat online`
                        : "Pelacakan tidak tersedia"}
                    </p>
                  )}
                </div>

                {u.id !== currentOwnerId && (
                  <button
                    type="button"
                    onClick={() => handleToggleActive(u.id, !u.is_active)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                      u.is_active
                        ? "border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                        : "border-court-200 dark:border-court-800 text-court-700 dark:text-court-300 hover:bg-court-50 dark:hover:bg-court-950/50"
                    }`}
                  >
                    {u.is_active ? "Nonaktifkan" : "Aktifkan"}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
