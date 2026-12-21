# BriefBot — Herodeco Creative Artwork
**Checkpoint 02 | v0.2.0 | 21 Desember 2026**

Aplikasi wawancara klien, brief profesional, approval versi, rubrik design match, dan change order. Ini adalah calon cloud pilot, bukan layanan produksi yang telah diuji online. Jangan gunakan data klien sungguhan sampai seluruh pengujian acceptance dan kontrol keamanan lulus.

## 0. Demo lokal
Buka public/index.html pada Chrome/Edge/Firefox. Mode ini tidak mengirim data keluar dan menyimpan proyek dalam browser. Data v0.1 pada origin yang sama dimigrasikan ringan dengan revision_no dan tanggal kedaluwarsa token. Demo tidak memerlukan Node.js, akun, atau API. Proyek demo Kopi Ruang Sore adalah fiktif.
Untuk mengubah kode: npm test lalu npm run build (Node LTS). Build default menghasilkan demo; variabel CF_PAGES=1 (disediakan Cloudflare) atau BRIEFBOT_CLOUD=1 menghasilkan cloud mode. Jangan mengunggah ZIP utuh sebagai file website; Cloudflare perlu isi repositori dan fungsi server.

## 1. Supabase (akun gratis; gunakan GitHub login)
1. Masuk https://supabase.com/dashboard; Continue with GitHub; buat organisasi Herodeco, Free plan dan project briefbot.
2. Pilih region Singapore bila tersedia. Simpan password database di password manager, jangan kirim ke chat atau GitHub.
3. SQL Editor > New query, buka supabase/schema.sql versi 0.2 dan salin **seluruh** isinya. Jalankan sekali di project kosong. Jangan jalankan schema ini di database yang sudah berisi tabel versi 0.1; versi 0.1 belum pernah diuji/deploy. Jika sudah ada schema, hentikan dan minta migration.
4. SQL Editor > New query: jalankan supabase/verify_schema.sql. Semua baris harus passed=true. Ini audit konfigurasi, bukan bukti bahwa isolasi tenant sudah diuji.
5. Buka Connect atau Settings > API Keys. Salin Project URL dan publishable key yang diawali sb_publishable_. Jangan gunakan secret/service_role atau password database. Kunci publishable berprivilege rendah dan tetap tunduk RLS.
6. Authentication > Providers: aktifkan Email; biarkan konfirmasi email. Untuk pilot, gunakan dua akun email uji yang berbeda. Batas email bawaan dapat memerlukan SMTP custom di kemudian hari; jangan beralih ke paid plan untuk menyelesaikan demo awal.
7. Setelah ada URL hosting, beri Site URL dan Redirect URLs tepat sesuai URL aplikasi (https).

## 2. GitHub
1. Buat private repository bernama briefbot pada akun Anda; pilih buat dengan README bila memakai GitHub Desktop.
2. Ekstrak BriefBot_Source_v0.2.zip ke folder sementara. Gunakan GitHub Desktop (https://desktop.github.com/) untuk clone repo ke komputer, lalu salin isi folder ZIP yang telah diekstrak ke folder clone (README, build.cjs, package.json, src/, server/, functions/, public/, supabase/, tests/, docs/). Jangan menyalin folder .git dari lokasi lain.
3. Review changes; commit "BriefBot v0.2 cloud pilot", lalu push. Pastikan repo private; file .env/.dev.vars asli tidak boleh masuk.
4. Alternatif developer via terminal: git clone URL_REPO; salin isi ZIP; git add .; git commit -m "BriefBot v0.2 cloud pilot"; git push.
5. GitHub hanya untuk source control. Jangan pakai GitHub Pages untuk SaaS komersial.

## 3. Cloudflare Pages (Free)
1. Daftar akun Cloudflare; Workers & Pages > Create > Pages > Connect to Git (nama menu dapat berubah). Gunakan integrasi GitHub, bukan dashboard Direct Upload, supaya Pages Functions ikut dibangun.
2. Otorisasi akses hanya pada repo briefbot. Pilih repo private tersebut dan branch main.
3. Framework preset: None; Build command: npm run build; Build output directory: public; Root directory: kosong bila isi ZIP menjadi root repo.
4. Tambahkan runtime/environment variables di Settings > Variables and Secrets: SUPABASE_URL = Project URL; SUPABASE_PUBLISHABLE_KEY = sb_publishable_... yang tadi disalin. Tidak perlu secret/service_role dan jangan membeli domain. Jika pengaturan baru tersedia setelah deploy awal, tambahkan lalu redeploy.
5. Deploy, gunakan URL pages.dev yang diberikan (bukan contoh URL). Jangan aktifkan Workers Paid. CF_PAGES=1 otomatis mengaktifkan cloud build; bila variabel itu tidak ada, set BRIEFBOT_CLOUD=1.
6. Di Supabase Authentication URL Configuration, masukkan URL situs dan URL redirect yang sama. Jika konfirmasi email mengarahkan kembali dengan fragment token, BriefBot membuang fragment tersebut dan meminta login bersih via server.
7. Buka deployment: layar harus menampilkan "Masuk ke workspace" (bukan demo). Buat akun uji, konfirmasi email dan login. Jangan memasukkan data klien rahasia.

## 4. Acceptance test (pilot)
- Desainer A: buat proyek dummy, kirim link via pesan pribadi ke HP. Klien isi 10 pertanyaan; persetujuan hanya bisa dilakukan setelah lengkap.
- Desainer A: muat ulang, pastikan brief terkunci. Buka dua tab; edit salah satu, coba simpan dari tab lama. Harus ditolak dan diminta muat ulang.
- Desainer B (browser/profile berbeda): tidak boleh melihat proyek A atau mengubah via API. Tautan valid hanya memuat data wawancara, tanpa token internal, owner_id, penilaian, atau revisi.
- Rotasi tautan oleh A membuat link lama tidak berlaku. Revoke menonaktifkan link; tautan baru berlaku 14 hari. Change order membuka versi berikut dan mengganti tautan.
- Uji login/logout, email confirmation, error konfigurasi, expired session, preview lokal di HP.
- Opsional pengujian REST sungguhan: jalankan tests/cloud-pilot.cjs memakai Node LTS dan enam env vars SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, BB_TEST_A_EMAIL, BB_TEST_A_PASSWORD, BB_TEST_B_EMAIL, BB_TEST_B_PASSWORD. Dua akun test harus sudah terdaftar & dikonfirmasi. Skrip membuat satu proyek fiktif, menguji deny/allow tiap operasi, dan meninggalkan proyek test. Jangan simpan kata sandi ke repo.
- Jika ada SQL atau deployment error: hentikan pilot; kirim teks error yang sudah menghapus credential. Jangan pakai service-role sebagai solusi masalah RLS.

## 5. Arsitektur dan proteksi
Browser -> Cloudflare Pages Functions /api/* (same-origin; sesi via Secure HttpOnly SameSite=Strict cookie) -> Supabase Auth / PostgREST.
Kode server tidak mengembalikan access/refresh token ke JavaScript. API yang diizinkan terbatas, POST/JSON, batas body 64 KiB, origin sama, timeout jaringan dan error generik. Supabase memakai publishable key + JWT user, tanpa elevated key. RLS membatasi SELECT owner, RPC security definer untuk mutasi dengan cek owner/token. Link klien token acak 64 hex, expiry 14 hari dan revocable. Revision_no mencegah stale write/approval. Snapshot approval ada di JSON server dan versi tidak dibuka ulang; change order versi baru dengan token baru. Rubrik match tetap manual. Token undangan harus dikirim secara privat; pemegang token dapat mewakili PIC tanpa verifikasi identitas formal. Link bukan tanda tangan elektronik tersertifikasi.
CSP script hash dihasilkan saat build; CSS inline masih diizinkan. Data pilot maksimal 100 proyek per list, 100 assessment, 200 revisi, 50 versi per proyek. Retensi/hapus data, audit admin, backup teruji, rate-limit publik tambahan, verifikasi identitas PIC, pembayaran, AI, dan upload persisten belum lengkap.

## 6. Status verifikasi 21 Desember 2026
- 18 tes Node lulus: logika inti, store demo, DOM stub, HTTP API dengan mocked Supabase; build cloud dan demo lulus, static syntax lulus. Tidak mengklaim pengujian browser penuh/live database, atau konfigurasi user sudah dilakukan.
- SQL schema belum dieksekusi di Postgres/Supabase. verify_schema.sql dan tests/cloud-pilot.cjs disiapkan untuk tahap aktivasi.
- User telah memiliki akun GitHub; Supabase dan Cloudflare belum dikonfirmasi dibuat. Belum ada URL live.
- Biaya wajib pengembangan/demo Rp0; free plans berlaku hingga kuota provider. Free Supabase dapat pause saat sepi, email default terbatas, dan tidak punya SLA produksi.
- Tidak ada pemanggilan LLM, penagihan, checkout atau akun berbayar yang diaktifkan.

## Referensi resmi
- https://supabase.com/docs/guides/getting-started/api-keys
- https://supabase.com/docs/guides/auth/passwords
- https://developers.cloudflare.com/pages/get-started/git-integration/
- https://developers.cloudflare.com/pages/functions/bindings/
- https://developers.cloudflare.com/pages/functions/routing/
- https://developers.cloudflare.com/pages/functions/pricing/
- https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
