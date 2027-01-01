# Catatan Update Berikutnya

> Status per 1 Jan 2027. Item 1–5 sebelumnya selesai; tersisa 1 item reproducibility (butuh Docker/pg_dump).

- [x] **1. Client vs server:** Klaim di `README.md` sudah disesuaikan dengan kondisi aktual (`54/77` `page.tsx` client-side untuk fitur belajar interaktif, sisanya shell/route server).
- [ ] **2. Reproducibility:** `npx supabase db dump --linked --schema public -f supabase/schema_snapshot.sql` butuh Docker Desktop / Podman (belum terpasang di mesin ini). Jalankan saat Docker atau `pg_dump` tersedia sebagai cadangan skema dasar.
