import Link from "next/link";
import {
  CheckCircle2,
  AlertTriangle,
  Database,
  Rocket,
  KeyRound,
  ArrowRight,
  ArrowLeft,
} from "lucide-react";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { ThemeToggle } from "@/components/ThemeToggle";

export const dynamic = "force-dynamic";

export default function SetupPage() {
  const configured = isSupabaseConfigured();
  const hasServiceKey = Boolean(
    process.env.SUPABASE_SERVICE_ROLE_KEY &&
      !process.env.SUPABASE_SERVICE_ROLE_KEY.includes("your-service-role")
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-10 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Aplikasi
          </Link>
          <ThemeToggle />
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                Setup Aplikasi KasBulan Tennis
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                Panduan menghubungkan Next.js ke database real Supabase & deploy ke Vercel.
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                configured
                  ? "bg-court-100 dark:bg-court-900/50 text-court-700 dark:text-court-300"
                  : "bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300"
              }`}
            >
              {configured ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Supabase Terhubung
                </>
              ) : (
                <>
                  <AlertTriangle className="h-4 w-4" />
                  Saat Ini Mode Dummy
                </>
              )}
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-5">
          <div className="flex items-start gap-3">
            <div className="h-8 w-8 rounded-lg bg-court-100 dark:bg-court-900/50 text-court-700 dark:text-court-300 flex items-center justify-center shrink-0">
              <Database className="h-4 w-4" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-semibold text-slate-900 dark:text-white">
                1. Jalankan Skema Database di Supabase
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Buat proyek baru di <span className="font-medium">supabase.com</span>, buka{" "}
                <span className="font-medium">SQL Editor</span>, lalu jalankan seluruh isi file{" "}
                <code className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded text-xs">
                  supabase/migrations/001_initial_schema.sql
                </code>
                . Skrip ini otomatis membuat tabel stok, isolasi harga modal khusus Owner (RLS), dan fungsi transaksi WAC.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tip: Di Supabase Dashboard → Authentication → Providers → Email, Anda bisa menonaktifkan{" "}
                <em>Confirm email</em> jika ingin Owner/Admin langsung login tanpa verifikasi email.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="h-8 w-8 rounded-lg bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
              <KeyRound className="h-4 w-4" />
            </div>
            <div className="space-y-2 flex-1">
              <h2 className="font-semibold text-slate-900 dark:text-white">
                2. Isi Environment Variables
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Salin <code className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded text-xs">.env.example</code> ke{" "}
                <code className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded text-xs">.env.local</code> (untuk lokal) dan masukkan di{" "}
                <span className="font-medium">Vercel → Settings → Environment Variables</span>:
              </p>
              <pre className="bg-slate-900 dark:bg-slate-950 border border-slate-800 text-slate-100 text-xs rounded-xl p-4 overflow-x-auto">
{`NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...`}
              </pre>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Status Service Role Key (untuk buat akun Admin dari UI):{" "}
                <span
                  className={
                    hasServiceKey
                      ? "text-court-700 dark:text-court-400 font-semibold"
                      : "text-amber-700 dark:text-amber-400 font-semibold"
                  }
                >
                  {hasServiceKey ? "Tersedia" : "Belum diisi"}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="h-8 w-8 rounded-lg bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0">
              <Rocket className="h-4 w-4" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-semibold text-slate-900 dark:text-white">
                3. Registrasi Owner Pertama & Deploy ke Vercel
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Setelah Environment Variables aktif, buka halaman Login untuk mendaftarkan akun{" "}
                <span className="font-medium">Owner pertama</span>. Setelah Owner terdaftar, pendaftaran publik otomatis terkunci dan akun Admin baru dibuat langsung oleh Owner dari menu <span className="font-medium">Pengguna</span>.
              </p>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3">
          <Link
            href="/login"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-court-600 text-white text-sm font-semibold hover:bg-court-700 transition-colors"
          >
            Ke Halaman Login
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
