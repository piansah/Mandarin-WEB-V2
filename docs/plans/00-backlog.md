# Catatan Update Berikutnya

> Backlog bersih per 31 Des 2026. Semua item termasuk upgrade 6 tier & 42 badge transparan baru sudah selesai.

1. Performa statistik: get_user_stats mengagregasi data semua user setiap kali dipanggil. Sekarang mungkin belum terasa, tapi akan melambat. Simpan total XP per user dan perbarui lewat trigger.
2. File terlalu besar: dashboard/page.tsx, thread-detail-panel.tsx, dan listening-practice-session.tsx masing-masing lebih dari 1.300 baris. Pecah menjadi hook dan komponen kecil.
3. Client vs server: README menyebut server-first, tetapi 55 dari 77 page.tsx memakai "use client".
4. Gambar: beberapa JPEG berukuran 2 MB lebih. Ubah ke WebP.
5. Kerapian repo: hapus tsc_output.txt dan fix-any.js, cek apakah tests/example.spec.ts masih dipakai, lalu gabungkan atau arsipkan folder migrations/ lama.
6. Reproducibility: skema dasar belum ada di migrasi (sudah kamu catat di README). Ini juga penting sebagai cadangan.