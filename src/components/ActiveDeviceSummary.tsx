"use client";

import { useEffect, useState } from "react";
import { MonitorSmartphone } from "lucide-react";
import { getActiveDeviceCountsAction } from "@/app/actions";

interface ActiveDeviceSummaryProps {
  initialCounts: Record<string, number>;
  trackingAvailable: boolean;
}

export function ActiveDeviceSummary({
  initialCounts,
  trackingAvailable,
}: ActiveDeviceSummaryProps) {
  const [counts, setCounts] = useState(initialCounts);
  const [error, setError] = useState(false);

  useEffect(() => {
    setCounts(initialCounts);
  }, [initialCounts]);

  useEffect(() => {
    if (!trackingAvailable) return;

    let disposed = false;
    async function refreshCounts() {
      try {
        const nextCounts = await getActiveDeviceCountsAction();
        if (!disposed) {
          setCounts(nextCounts);
          setError(false);
        }
      } catch (refreshError) {
        console.error("Gagal memperbarui ringkasan sesi perangkat", refreshError);
        if (!disposed) setError(true);
      }
    }

    const initialRefresh = window.setTimeout(() => {
      void refreshCounts();
    }, 2_000);
    const intervalId = window.setInterval(() => {
      void refreshCounts();
    }, 15_000);

    return () => {
      disposed = true;
      window.clearTimeout(initialRefresh);
      window.clearInterval(intervalId);
    };
  }, [trackingAvailable]);

  const activeAccounts = Object.values(counts).filter((count) => count > 0).length;
  const activeDevices = Object.values(counts).reduce(
    (total, count) => total + count,
    0,
  );

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 shrink-0 rounded-xl bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300 flex items-center justify-center">
          <MonitorSmartphone className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-bold text-slate-900 dark:text-white">
            Login Owner/Admin Saat Ini
          </h2>
          {trackingAvailable ? (
            <>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Akun dan perangkat aktif, diperbarui otomatis setiap 15 detik.
              </p>
              <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
                <p className="text-sm text-slate-700 dark:text-slate-200">
                  <strong className="text-lg">{activeAccounts}</strong>{" "}
                  akun login
                </p>
                <p className="text-sm text-slate-700 dark:text-slate-200">
                  <strong className="text-lg">{activeDevices}</strong>{" "}
                  perangkat online
                </p>
              </div>
              {error && (
                <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">
                  Gagal memperbarui data login. Angka mungkin belum terbaru.
                </p>
              )}
            </>
          ) : (
            <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
              Statistik lintas perangkat tidak tersedia dalam Mode Demo.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
