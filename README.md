# Medical Scan Handwriting API

Backend REST API untuk autentikasi dan transkripsi foto tulisan tangan. API ini
mengintegrasikan Gemini, Qwen, dan Claude secara langsung melalui endpoint
provider; ini bukan MCP server. API key hanya disimpan di backend.

## Menjalankan lokal

```powershell
Copy-Item .env.example .env
npm install
npm run dev
```

Isi `JWT_SECRET` dan API key provider yang akan dipakai di `.env`. Provider tanpa
key dilewati dalam mode `auto`. Qwen menggunakan OpenRouter secara default; ubah
`QWEN_PROVIDER` menjadi `dashscope` untuk Alibaba DashScope.

Saat database lokal masih kosong, aplikasi development membuat akun awal:

- Admin: `admin@inventaris.com` / `password123`
- Staf: `staf@inventaris.com` / `password123`

Akun tersebut hanya untuk development. Di production, isi
`INITIAL_ADMIN_EMAIL` dan `INITIAL_ADMIN_PASSWORD` (minimal 16 karakter) agar
admin awal dibuat dengan password hash yang aman. Jangan jalankan `npm run seed`
di production.

## Route API

Swagger UI: `/api-docs`; OpenAPI JSON: `/api-docs.json`.

| Method | Route | Auth | Kegunaan |
| --- | --- | --- | --- |
| `POST` | `/api/login` | Tidak | Mendapatkan JWT |
| `POST` | `/api/activate` | Tidak | Membuat kata sandi dan aktivasi akun |
| `GET` | `/api/me` | Bearer JWT | Profil pengguna |
| `GET` | `/api/users` | Admin | Daftar akun |
| `POST` | `/api/users` | Admin | Membuat undangan staf |
| `POST` | `/api/users/:id/resend-activation` | Admin | Mengirim ulang tautan aktivasi |
| `GET` | `/api/notifications` | Bearer JWT | Daftar notifikasi akun |
| `PATCH` | `/api/notifications/:id/read` | Bearer JWT | Menandai notifikasi dibaca |
| `GET` | `/api/scan/providers` | Bearer JWT | Melihat provider OCR yang tersedia |
| `POST` | `/api/scan` | Bearer JWT | Transkripsi gambar |
| `GET` | `/api/transcripts` | Bearer JWT | Riwayat transkripsi |
| `GET` | `/api/attendance` | Bearer JWT | Riwayat absensi (staf: milik sendiri, admin: semua) |
| `POST` | `/api/attendance` | Staf | Absen Masuk/Pulang dengan validasi lokasi dan foto opsional |
| `GET` | `/api/attendance/settings` | Admin | Melihat lokasi dan radius kantor |
| `PUT` | `/api/attendance/settings` | Admin | Mengatur koordinat dan radius kantor |

Absensi memakai dua sesi: `check_in` dan `check_out`. Pulang hanya bisa dicatat
setelah Masuk pada tanggal yang sama, dan setiap sesi hanya dapat dicatat sekali
per hari. Admin harus mengatur lokasi kantor terlebih dahulu melalui
`PUT /api/attendance/settings` dengan JSON `latitude`, `longitude`, dan
`radiusMeters` (10–5000). Staf mengirim lokasi GPS dan akurasinya sebagai
`multipart/form-data`; foto `photo` dan catatan `note` opsional. Foto memerlukan
konfigurasi Cloudinary lengkap dan dibatasi 4 MB.

Admin membuat akun staf dengan `name`, `username`, dan `email`. Backend mengirim
tautan aktivasi lewat SMTP; pengguna mengatur kata sandinya sendiri melalui
tautan tersebut. Atur `APP_ACTIVATION_URL` sesuai skema deep link aplikasi.
Notifikasi undangan dan aktivasi masuk ke akun admin yang membuat undangan.
Jika SMTP tidak dikonfigurasi di development, tautan simulasi dicetak ke log
backend.

Saat menguji web di ponsel melalui kabel USB, Metro saja tidak cukup diteruskan.
Jika Metro berjalan di port 8081 dan API di port 5600, jalankan di komputer:

```powershell
adb reverse tcp:8081 tcp:8081
adb reverse tcp:5600 tcp:5600
```

Untuk akses melalui Wi-Fi, atur `EXPO_PUBLIC_API_URL` ke alamat IP laptop yang
dapat dijangkau ponsel, misalnya `http://192.168.1.10:5600/api`, dan pastikan
firewall mengizinkan koneksi masuk pada port 5600.

`POST /api/scan` menerima `multipart/form-data`: `image` (JPEG, PNG, atau WebP,
maksimal 4 MB) dan `provider` opsional (`auto`, `gemini`, `qwen`, atau `claude`).
`auto` mencoba provider yang terkonfigurasi berurutan: Gemini, Qwen, lalu Claude.
Memilih provider secara eksplisit tidak melakukan fallback. Hasil memuat teks,
provider yang berhasil, dan provider yang gagal sebelum fallback. Gambar dikirim
ke provider model yang dipilih; pada mode `auto`, gambar dapat diteruskan ke
provider berikutnya jika percobaan sebelumnya gagal. Cloudinary opsional untuk
menyimpan gambar; tanpa konfigurasinya, teks tetap disimpan dan `imageUrl` bernilai
`null`.

## Environment

Konfigurasi tersedia di `.env.example`. Untuk deployment, tambahkan secret lewat
dashboard platform hosting, jangan commit `.env`:

- `JWT_SECRET`
- `INITIAL_ADMIN_EMAIL` dan `INITIAL_ADMIN_PASSWORD`
- Satu atau lebih dari `GEMINI_API_KEY`, `OPENROUTER_API_KEY` /
  `DASHSCOPE_API_KEY`, `ANTHROPIC_API_KEY`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, dan
  `CLOUDINARY_API_SECRET` bila gambar perlu disimpan

## Vercel

Konfigurasi `vercel.json` mengekspor Express sebagai function agar seluruh route
termasuk Swagger dapat diakses melalui satu deployment. Atur environment variables
di Vercel sebelum menggunakan endpoint yang memerlukannya.

SQLite saat ini memakai `/tmp` di Vercel. Penyimpanan tersebut bersifat sementara
dan tidak cocok untuk data pengguna/riwayat yang harus bertahan; gunakan database
managed yang persisten sebelum mengandalkan deployment untuk produksi.
