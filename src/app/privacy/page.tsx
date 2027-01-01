/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/*
   page.tsx -- Always-light Privacy Policy Page */

import { Metadata } from "next"
import Link from "next/link"

export const metadata: Metadata = {
  title: "Kebijakan Privasi - Journey Learning",
  description: "Kebijakan Privasi penggunaan aplikasi Journey Learning.",
}

export default function PrivacyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {/* Quiet top bar matching landing & login */}
      <header className="sticky top-0 z-20 border-b border-border/60 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-4xl items-center justify-between gap-4 px-4 sm:h-16 sm:px-6">
          <Link href="/" className="flex items-center gap-2 focus-visible:outline-none">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
              <span lang="zh-CN" className="font-hanzi text-xl leading-none text-white">
                木
              </span>
            </div>
            <span className="text-base font-semibold tracking-tight text-foreground">
              JOURNEY<span className="ml-0.5 text-lg text-primary">.</span>
            </span>
          </Link>

          <div className="flex items-center gap-4 text-xs font-medium text-muted-foreground sm:text-sm">
            <Link href="/terms" className="transition-colors hover:text-foreground">
              Ketentuan
            </Link>
            <Link href="/login" className="transition-colors hover:text-foreground">
              Masuk
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        <article className="rounded-2xl border border-border/70 bg-card p-6 sm:p-10">
          <div className="border-b border-border/60 pb-6">
            <p className="text-xs font-medium text-primary">Dokumen legal</p>
            <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Kebijakan Privasi
            </h1>
            <p className="mt-2 text-xs text-muted-foreground">
              Terakhir diperbarui:{" "}
              {new Date().toLocaleDateString("id-ID", {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </p>
          </div>

          <div className="mt-8 space-y-7 text-sm leading-relaxed text-muted-foreground">
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-foreground sm:text-lg">
                1. Informasi yang Kami Kumpulkan
              </h2>
              <p>
                Journey Learning hanya mengumpulkan informasi yang diperlukan untuk memberikan pengalaman belajar terbaik bagi kamu. Saat kamu menggunakan aplikasi kami, kami dapat mengumpulkan:
              </p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>
                  <strong className="font-medium text-foreground">Informasi Profil Akun:</strong> Nama, alamat email, dan foto profil (diperoleh melalui autentikasi Google).
                </li>
                <li>
                  <strong className="font-medium text-foreground">Data Pembelajaran:</strong> Progres belajar, riwayat flashcard (kartu yang diingat/lupa), statistik streak, dan preferensi akun kamu.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-foreground sm:text-lg">
                2. Penggunaan Informasi
              </h2>
              <p>Informasi yang kami kumpulkan digunakan semata-mata untuk:</p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>Menyediakan, memelihara, dan meningkatkan kualitas aplikasi pembelajaran.</li>
                <li>Menyesuaikan algoritma spaced repetition dengan histori belajar kamu sehingga kartu yang muncul akurat.</li>
                <li>Menyimpan progres harian (streak) dan pengalaman yang dipersonalisasi.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-foreground sm:text-lg">
                3. Keamanan Data
              </h2>
              <p>
                Kami mengambil langkah-langkah keamanan yang wajar untuk melindungi informasi kamu dari akses, perubahan, pengungkapan, atau penghancuran yang tidak sah. Data otentikasi ditangani dengan aman, dan sandi/kredensial Google kamu tidak pernah disimpan di server kami secara langsung (menggunakan sistem OAuth yang aman).
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-foreground sm:text-lg">
                4. Berbagi Informasi Pihak Ketiga
              </h2>
              <p>
                Kami{" "}
                <strong className="font-medium text-foreground">
                  tidak menjual, memperdagangkan, atau menyewakan
                </strong>{" "}
                informasi identitas pribadi kamu kepada pihak ketiga. Kami hanya dapat membagikan data anonim secara agregat untuk keperluan analitik demi meningkatkan layanan.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-foreground sm:text-lg">
                5. Hak Akses dan Penghapusan
              </h2>
              <p>
                Kamu berhak mengakses, memperbaiki, atau meminta penghapusan data pribadi kamu kapan saja. Saat ini fitur hapus akun mandiri belum tersedia di dalam aplikasi; untuk meminta penghapusan akun dan seluruh progres pembelajaran, silakan kirim permintaan melalui{" "}
                <strong className="font-medium text-foreground">
                  fitur pelaporan bug
                </strong>{" "}
                di dalam aplikasi atau hubungi administrator Journey Learning (dengan menyertakan email akun Google yang terdaftar).
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-foreground sm:text-lg">
                6. Perubahan Kebijakan
              </h2>
              <p>
                Kebijakan Privasi ini dapat diperbarui dari waktu ke waktu. Kami menyarankan kamu untuk meninjau halaman ini secara berkala untuk mengetahui perubahan apa pun. Penggunaan aplikasi ini menunjukkan bahwa kamu setuju dengan kebijakan yang berlaku.
              </p>
            </section>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-6 text-xs">
            <Link href="/" className="font-medium text-muted-foreground transition-colors hover:text-foreground">
              ← Kembali ke beranda
            </Link>
            <Link href="/terms" className="font-medium text-primary hover:underline">
              Baca Ketentuan Layanan →
            </Link>
          </div>
        </article>
      </main>
    </div>
  )
}
