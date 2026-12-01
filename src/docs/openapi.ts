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
                required: ["email", "token"],
                properties: {
                  email: { type: "string", format: "email" },
                  token: { type: "string" },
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
  },
};
