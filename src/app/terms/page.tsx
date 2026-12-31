/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/*
   page.tsx -- Always-light Terms of Service Page */

import { Metadata } from "next"
import Link from "next/link"

export const metadata: Metadata = {
  title: "Ketentuan Layanan - Journey Learning",
  description: "Ketentuan Layanan penggunaan aplikasi Journey Learning.",
}

export default function TermsPage() {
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
            <Link href="/privacy" className="transition-colors hover:text-foreground">
              Privasi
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
              Ketentuan Layanan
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
                1. Penerimaan Ketentuan
              </h2>
              <p>
                Dengan mengakses dan menggunakan aplikasi Journey Learning, kamu menyetujui untuk terikat oleh Ketentuan Layanan ini. Jika kamu tidak setuju dengan ketentuan apa pun, kamu dilarang menggunakan atau mengakses aplikasi ini.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-foreground sm:text-lg">
                2. Penggunaan Layanan
              </h2>
              <p>
                Journey Learning menyediakan platform pembelajaran bahasa Mandarin menggunakan sistem flashcard dan pengulangan berkala (spaced repetition).
              </p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>Kamu setuju untuk menggunakan layanan ini hanya untuk tujuan pembelajaran pribadi dan non-komersial.</li>
                <li>Kamu bertanggung jawab atas menjaga kerahasiaan akun login Google kamu yang tertaut dengan layanan ini.</li>
                <li>Kamu tidak diperbolehkan menggunakan layanan ini untuk tindakan yang melanggar hukum atau mengganggu server kami.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-foreground sm:text-lg">
                3. Konten Pengguna
              </h2>
              <p>
                Kamu mungkin dapat menambahkan flashcard, catatan, atau konten pribadi lainnya. Kamu bertanggung jawab penuh atas konten yang kamu buat. Journey Learning berhak menghapus konten yang dianggap melanggar norma atau ketentuan tanpa pemberitahuan sebelumnya.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-foreground sm:text-lg">
                4. Ketersediaan Layanan
              </h2>
              <p>
                Kami berusaha semaksimal mungkin untuk memastikan layanan berjalan dengan baik. Namun, kami tidak menjamin bahwa layanan tidak akan terganggu, aman dari celah, atau bebas dari kesalahan. Layanan dapat ditangguhkan sementara untuk pemeliharaan.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-foreground sm:text-lg">
                5. Perubahan Ketentuan
              </h2>
              <p>
                Journey Learning berhak memperbarui atau mengubah Ketentuan Layanan ini kapan saja. Perubahan akan berlaku segera setelah dipublikasikan di halaman ini. Penggunaan berkelanjutan kamu atas aplikasi ini setelah perubahan merupakan persetujuan kamu terhadap ketentuan yang baru.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-foreground sm:text-lg">
                6. Hubungi Kami
              </h2>
              <p>
                Jika kamu memiliki pertanyaan tentang Ketentuan Layanan ini, silakan hubungi tim dukungan kami melalui fitur pelaporan bug atau hubungi administrator Journey Learning.
              </p>
            </section>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-6 text-xs">
            <Link href="/" className="font-medium text-muted-foreground transition-colors hover:text-foreground">
              ← Kembali ke beranda
            </Link>
            <Link href="/privacy" className="font-medium text-primary hover:underline">
              Baca Kebijakan Privasi →
            </Link>
          </div>
        </article>
      </main>
    </div>
  )
}
