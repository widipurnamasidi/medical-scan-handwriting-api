import express from "express";
import cors from "cors";
import swaggerUi from "swagger-ui-express";
import apiRoutes from "./routes/apiRoutes";
import { openapiSpec } from "./docs/openapi";

const app = express();

app.use(cors());
app.use(express.json({ limit: "6mb" }));
app.use(express.urlencoded({ extended: true }));

app.get("/api-docs.json", (_req, res) => {
  res.json(openapiSpec);
});

app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(openapiSpec));

app.get("/", (_req, res) => {
  res.json({
    status: "OK",
    message: "Backend TypeScript aktif.",
    docs: "/api-docs",
    openapi: "/api-docs.json",
    routes: [
      "POST /api/activate",
      "POST /api/login",
      "GET  /api/me",
      "GET  /api/users (admin)",
      "POST /api/users (admin)",
      "POST /api/users/:id/resend-activation (admin)",
      "GET  /api/notifications",
      "PATCH /api/notifications/:id/read",
      "POST /api/scan",
      "GET  /api/scan/providers",
      "GET  /api/transcripts",
      "GET  /api/attendance",
      "POST /api/attendance",
      "GET  /api/attendance/settings (admin)",
      "PUT  /api/attendance/settings (admin)",
    ],
  });
});

app.use("/api", apiRoutes);

export default app;
