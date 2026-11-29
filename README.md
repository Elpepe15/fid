# Future.id — Vercel + PostgreSQL

Versi ini sudah tidak memakai Supabase. Frontend tetap HTML/CSS/JavaScript, backend menggunakan Vercel Functions, PostgreSQL (disarankan Neon), autentikasi password hash bcrypt, dan session cookie HttpOnly.

## 1. Siapkan database
1. Buat database PostgreSQL di Neon atau penyedia PostgreSQL lain.
2. Buka SQL Editor dan jalankan seluruh isi `database.sql`.
3. Salin connection string pooled database untuk environment `DATABASE_URL`.

## 2. Environment variables
Tambahkan pada Vercel → Project → Settings → Environment Variables:

- `DATABASE_URL`: connection string PostgreSQL (gunakan pooled URL untuk aplikasi serverless).
- `SESSION_SECRET`: string acak panjang (minimal 32 karakter). Buat dengan `openssl rand -base64 48`.

Jangan commit `.env` atau membagikan connection string.

## 3. Deploy
1. Upload repository ini ke GitHub atau import repository ke Vercel.
2. Framework preset: Other.
3. Root Directory: `./`.
4. Build Command: kosongkan; Output Directory: `.`.
5. Tambahkan dua environment variables di atas lalu deploy.

Vercel menjalankan handler `api/[...path].js` sebagai Function Node.js.

## 4. Buat Admin pertama
1. Daftar akun melalui halaman `/register.html` seperti akun siswa biasa.
2. Di Neon SQL Editor jalankan perintah berikut dengan email akun yang didaftarkan:

```sql
UPDATE profiles SET role = 'admin' WHERE email = 'email-admin@contoh.com';
```

3. Logout lalu login kembali agar role terbaru terbaca.
4. Untuk Guru BK, Admin dapat mengubah role pengguna melalui dashboard.

Registrasi publik selalu membuat role `student`. Role Admin/Guru BK tidak dapat dipilih dari formulir publik.

## 5. Catatan migrasi data dari Supabase lama
- Password akun lama tidak dapat dipindahkan langsung karena sistem autentikasi sebelumnya dikelola Supabase. Pengguna perlu membuat password baru melalui registrasi di sistem ini.
- Data tabel lama perlu diekspor sebagai CSV lalu diimpor ke tabel PostgreSQL yang sesuai. Pertahankan UUID pada `profiles.id` dan foreign key pada tabel terkait jika ingin mempertahankan relasi.
- Jangan mengimpor kolom `auth.users` atau password hash Supabase ke `profiles.password_hash`.
- File `supabase-schema.sql` dan file migrasi Supabase lama dihapus dari paket agar tidak membingungkan.

## 6. Keamanan dan batasan versi
- Session disimpan dalam cookie `HttpOnly`, `SameSite=Lax`, dan `Secure` di production.
- Password di-hash menggunakan bcrypt (minimal 8 karakter; maksimal 72 byte).
- API memeriksa role dan kepemilikan data di server; identitas pemilik record tidak diambil dari input browser.
- Endpoint data memakai allowlist tabel/kolom.
- Rate limiting lanjutan, reset password/email, verifikasi email, audit log, dan backup terjadwal belum disiapkan.
- Materi saat ini menyimpan URL eksternal; project asli tidak memiliki fitur upload file. Tidak ada storage bucket pada versi ini.

## 7. Pengembangan lokal
```bash
npm install
```
Jalankan menggunakan Vercel CLI agar routing Functions sama dengan deployment, setelah mengisi environment variables lokal (`.env.local`).

## 8. Halaman workspace berdasarkan peran
- `dashboard.html` menjadi halaman ringkasan untuk Siswa, Guru BK, dan Admin.
- `module.html?view=...` menjadi halaman terpisah untuk setiap layanan sesuai role akun.
- `assets/module.js` menangani tampilan dan interaksi halaman modul; `assets/dashboard.js` menangani ringkasan dan navigasi.
- Materi eksplorasi bidang karier dan informasi pendidikan pada versi ini merupakan konten pengantar statis. Konten yang dikelola melalui Admin/Guru BK tersimpan pada tabel `career_resources` dan `career_fields`.
- Rekomendasi karier menggunakan hasil refleksi asesmen sederhana sebagai bahan eksplorasi, bukan hasil tes psikologis tervalidasi atau penentu pilihan karier.
- Fitur upload berkas, penjadwalan kalender terintegrasi, backup otomatis, dan catatan konseling privat terstruktur belum tersedia.
