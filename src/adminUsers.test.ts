import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { AddressInfo } from "node:net";
import { test } from "node:test";
import jwt from "jsonwebtoken";

function restoreEnvironment(
  name: string,
  value: string | undefined,
): void {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

test("admin invite activates a password and sends an admin notification", async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "inventaris-admin-users-"));
  const env = {
    SQLITE_DB_PATH: process.env.SQLITE_DB_PATH,
    NODE_ENV: process.env.NODE_ENV,
    JWT_SECRET: process.env.JWT_SECRET,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASS: process.env.SMTP_PASS,
    APP_ACTIVATION_URL: process.env.APP_ACTIVATION_URL,
  };
  process.env.SQLITE_DB_PATH = path.join(directory, "test.sqlite");
  process.env.NODE_ENV = "test";
  const jwtSecret = "test-only-jwt-secret-with-sufficient-length";
  process.env.JWT_SECRET = jwtSecret;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  process.env.APP_ACTIVATION_URL = "inventaris-test://activate";

  let server: import("node:http").Server | undefined;
  let db: import("sqlite").Database | undefined;

  try {
    const [{ default: app }, { default: initDB }] = await Promise.all([
      import("./app"),
      import("./database"),
    ]);
    db = await initDB();

    const adminToken = jwt.sign(
      { id: 1, email: "admin@inventaris.com", role: "admin" },
      jwtSecret,
    );
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>((resolve, reject) => {
      server?.once("listening", resolve);
      server?.once("error", reject);
    });
    const address = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${address.port}/api`;
    const authHeader = { Authorization: `Bearer ${adminToken}` };

    const createResponse = await fetch(`${baseUrl}/users`, {
      method: "POST",
      headers: { ...authHeader, "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Test Staff",
        username: "test.staff",
        email: "test.staff@example.com",
      }),
    });
    assert.equal(createResponse.status, 201);
    const created = (await createResponse.json()) as {
      user: { id: number; username: string; is_active: number };
      developmentActivationLink: string;
    };
    assert.equal(created.user.username, "test.staff");
    assert.equal(created.user.is_active, 0);

    const activationLink = new URL(created.developmentActivationLink);
    const activationResponse = await fetch(`${baseUrl}/activate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "test.staff@example.com",
        token: activationLink.searchParams.get("token"),
        password: "a-strong-test-password",
      }),
    });
    assert.equal(activationResponse.status, 200);

    const loginResponse = await fetch(`${baseUrl}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "TEST.STAFF",
        password: "a-strong-test-password",
      }),
    });
    assert.equal(loginResponse.status, 200);

    const notificationsResponse = await fetch(`${baseUrl}/notifications`, {
      headers: authHeader,
    });
    assert.equal(notificationsResponse.status, 200);
    const notifications = (await notificationsResponse.json()) as {
      data: { id: number; type: string }[];
      unreadCount: number;
    };
    assert.equal(notifications.unreadCount, 2);
    assert.deepEqual(
      notifications.data.map((item) => item.type).sort(),
      ["user_activated", "user_invited"],
    );

    const staffTokenResponse = (await loginResponse.json()) as {
      token: string;
    };
    const forbiddenResponse = await fetch(`${baseUrl}/users`, {
      headers: { Authorization: `Bearer ${staffTokenResponse.token}` },
    });
    assert.equal(forbiddenResponse.status, 403);

    const markReadResponse = await fetch(
      `${baseUrl}/notifications/${notifications.data[0].id}/read`,
      { method: "PATCH", headers: authHeader },
    );
    assert.equal(markReadResponse.status, 200);
    const updatedNotificationsResponse = await fetch(
      `${baseUrl}/notifications`,
      { headers: authHeader },
    );
    const updatedNotifications = (await updatedNotificationsResponse.json()) as {
      unreadCount: number;
    };
    assert.equal(updatedNotifications.unreadCount, 1);

    const duplicateResponse = await fetch(`${baseUrl}/users`, {
      method: "POST",
      headers: { ...authHeader, "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Duplicate Staff",
        username: "TEST.STAFF",
        email: "another@example.com",
      }),
    });
    assert.equal(duplicateResponse.status, 409);

    assert.ok(
      await db.get<{ password: string }>(
        "SELECT password FROM users WHERE id = ?",
        [created.user.id],
      ),
    );
  } finally {
    if (server?.listening) {
      await new Promise<void>((resolve, reject) => {
        server?.close((error) => (error ? reject(error) : resolve()));
      });
    }
    if (db) await db.close();
    restoreEnvironment("SQLITE_DB_PATH", env.SQLITE_DB_PATH);
    restoreEnvironment("NODE_ENV", env.NODE_ENV);
    restoreEnvironment("JWT_SECRET", env.JWT_SECRET);
    restoreEnvironment("SMTP_USER", env.SMTP_USER);
    restoreEnvironment("SMTP_PASS", env.SMTP_PASS);
    restoreEnvironment("APP_ACTIVATION_URL", env.APP_ACTIVATION_URL);
    rmSync(directory, { recursive: true, force: true });
  }
});
