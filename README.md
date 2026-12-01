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
| `POST` | `/api/activate` | Tidak | Aktivasi akun |
| `GET` | `/api/me` | Bearer JWT | Profil pengguna |
| `GET` | `/api/scan/providers` | Bearer JWT | Melihat provider OCR yang tersedia |
| `POST` | `/api/scan` | Bearer JWT | Transkripsi gambar |
| `GET` | `/api/transcripts` | Bearer JWT | Riwayat transkripsi |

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
