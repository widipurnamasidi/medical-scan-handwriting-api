const bearerAuth = [{ bearerAuth: [] }];

export const openapiSpec = {
  openapi: "3.0.0",
  info: {
    title: "Medical Scan Handwriting & Inventaris API",
    version: "1.0.0",
    description:
      "REST API untuk autentikasi dan transkripsi tulisan tangan menggunakan Gemini, Qwen, atau Claude.",
  },
  servers: [{ url: "/" }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
  },
  paths: {
    "/api/activate": {
      post: {
        tags: ["Auth"],
        summary: "Aktivasi akun menggunakan email dan token",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "token", "password"],
                properties: {
                  email: { type: "string", format: "email" },
                  token: { type: "string" },
                  password: { type: "string", minLength: 8, maxLength: 128 },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Akun berhasil diaktifkan" },
          "400": { description: "Email atau token tidak valid" },
        },
      },
    },
    "/api/login": {
      post: {
        tags: ["Auth"],
        summary: "Login dan mendapatkan JWT",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: { type: "string", format: "email" },
                  password: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Login berhasil" },
          "401": { description: "Email atau password salah" },
        },
      },
    },
    "/api/me": {
      get: {
        tags: ["Auth"],
        summary: "Melihat profil pengguna aktif",
        security: bearerAuth,
        responses: {
          "200": { description: "Profil pengguna" },
          "401": { description: "Token tidak valid" },
        },
      },
      "/api/users": {
        get: {
          tags: ["Users"],
          summary: "Melihat daftar akun",
          security: bearerAuth,
          responses: {
            "200": { description: "Daftar pengguna tanpa data kata sandi" },
            "403": { description: "Hanya admin yang dapat mengakses" },
          },
        },
        post: {
          tags: ["Users"],
          summary: "Membuat undangan akun staf",
          description:
            "Admin membuat akun belum aktif. Pengguna menerima tautan untuk mengatur kata sandi.",
          security: bearerAuth,
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["name", "username", "email"],
                  properties: {
                    name: { type: "string", maxLength: 100 },
                    username: {
                      type: "string",
                      minLength: 3,
                      maxLength: 32,
                      pattern: "^[a-zA-Z0-9._-]+$",
                    },
                    email: { type: "string", format: "email" },
                  },
                },
              },
            },
          },
          responses: {
            "201": { description: "Akun dibuat dan tautan aktivasi dikirim" },
            "409": { description: "Email atau username sudah digunakan" },
            "503": { description: "Email aktivasi gagal dikirim" },
          },
        },
      },
      "/api/users/{id}/resend-activation": {
        post: {
          tags: ["Users"],
          summary: "Mengirim ulang tautan aktivasi",
          security: bearerAuth,
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            "200": { description: "Tautan aktivasi berhasil dikirim ulang" },
            "404": { description: "Pengguna belum aktif tidak ditemukan" },
          },
        },
      },
      "/api/notifications": {
        get: {
          tags: ["Notifications"],
          summary: "Melihat notifikasi akun aktif",
          security: bearerAuth,
          responses: {
            "200": { description: "Daftar notifikasi dan jumlah yang belum dibaca" },
          },
        },
      },
      "/api/notifications/{id}/read": {
        patch: {
          tags: ["Notifications"],
          summary: "Menandai notifikasi sebagai dibaca",
          security: bearerAuth,
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            "200": { description: "Notifikasi berhasil ditandai dibaca" },
            "404": { description: "Notifikasi tidak ditemukan" },
          },
        },
      },
    },
    "/api/scan/providers": {
      get: {
        tags: ["Scan"],
        summary: "Melihat provider OCR yang tersedia",
        security: bearerAuth,
        responses: {
          "200": { description: "Daftar provider dan status konfigurasinya" },
          "401": { description: "Token tidak valid" },
        },
      },
    },
    "/api/scan": {
      post: {
        tags: ["Scan"],
        summary: "Transkripsikan foto tulisan tangan",
        description:
          "Mode auto mencoba Gemini, Qwen, lalu Claude berurutan. Provider eksplisit tidak melakukan fallback.",
        security: bearerAuth,
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                required: ["image"],
                properties: {
                  image: {
                    type: "string",
                    format: "binary",
                    description: "JPEG, PNG, atau WebP, maksimal 4 MB",
                  },
                  provider: {
                    type: "string",
                    enum: ["auto", "gemini", "qwen", "claude"],
                    default: "auto",
                  },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Hasil transkripsi dan provider yang digunakan" },
          "400": { description: "Request tidak valid" },
          "413": { description: "Gambar melebihi 4 MB" },
          "502": { description: "Provider OCR gagal" },
          "503": {
            description:
              "Provider OCR belum dikonfigurasi atau konfigurasi penyimpanan gambar tidak lengkap",
          },
        },
      },
    },
    "/api/transcripts": {
      get: {
        tags: ["Scan"],
        summary: "Mengambil riwayat transkripsi",
        security: bearerAuth,
        responses: {
          "200": { description: "Riwayat transkripsi" },
          "401": { description: "Token tidak valid" },
        },
      },
    },
    "/api/attendance": {
      get: {
        tags: ["Attendance"],
        summary: "Melihat riwayat absensi",
        description:
          "Staf hanya melihat catatan miliknya; admin dapat melihat semua catatan.",
        security: bearerAuth,
        responses: {
          "200": { description: "Daftar absensi dan status konfigurasi kantor" },
          "401": { description: "Token tidak valid" },
        },
      },
      post: {
        tags: ["Attendance"],
        summary: "Mencatat sesi Masuk atau Pulang",
        description:
          "Khusus staf. Lokasi harus berada dalam radius kantor dan foto opsional.",
        security: bearerAuth,
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                required: [
                  "session",
                  "latitude",
                  "longitude",
                  "accuracyMeters",
                ],
                properties: {
                  session: {
                    type: "string",
                    enum: ["check_in", "check_out"],
                  },
                  latitude: { type: "number", minimum: -90, maximum: 90 },
                  longitude: { type: "number", minimum: -180, maximum: 180 },
                  accuracyMeters: { type: "number", minimum: 0, maximum: 1000 },
                  note: { type: "string", maxLength: 500 },
                  photo: {
                    type: "string",
                    format: "binary",
                    description: "Opsional; JPEG, PNG, atau WebP, maksimal 4 MB",
                  },
                },
              },
            },
          },
        },
        responses: {
          "201": { description: "Absensi berhasil dicatat" },
          "403": { description: "Lokasi di luar radius kantor" },
          "409": { description: "Sesi sudah tercatat atau Masuk diperlukan" },
          "413": { description: "Foto melebihi 4 MB" },
          "422": { description: "Akurasi GPS tidak mencukupi" },
          "503": { description: "Penyimpanan foto belum dikonfigurasi" },
        },
      },
    },
    "/api/attendance/settings": {
      get: {
        tags: ["Attendance"],
        summary: "Melihat lokasi kantor absensi",
        security: bearerAuth,
        responses: {
          "200": { description: "Pengaturan lokasi kantor" },
          "403": { description: "Hanya admin yang dapat mengakses" },
        },
      },
      put: {
        tags: ["Attendance"],
        summary: "Mengatur koordinat dan radius kantor",
        description: "Hanya admin. Radius yang diterima 10–5000 meter.",
        security: bearerAuth,
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["latitude", "longitude", "radiusMeters"],
                properties: {
                  latitude: { type: "number", minimum: -90, maximum: 90 },
                  longitude: { type: "number", minimum: -180, maximum: 180 },
                  radiusMeters: { type: "number", minimum: 10, maximum: 5000 },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Pengaturan lokasi berhasil diperbarui" },
          "403": { description: "Hanya admin yang dapat mengakses" },
        },
      },
    },
  },
};
