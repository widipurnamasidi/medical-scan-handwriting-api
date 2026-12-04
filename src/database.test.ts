import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import sqlite3 from "sqlite3";
import { open } from "sqlite";
import initDB from "./database";

test("existing transcript tables are migrated to allow scans without image storage", async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "medical-scan-db-"));
  const databasePath = path.join(directory, "test.sqlite");
  const originalDatabasePath = process.env.SQLITE_DB_PATH;
  const originalNodeEnv = process.env.NODE_ENV;
  process.env.SQLITE_DB_PATH = databasePath;
  process.env.NODE_ENV = "test";

  const legacyDb = await open({
    filename: databasePath,
    driver: sqlite3.Database,
  });
  await legacyDb.exec(`
    CREATE TABLE groups (id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL);
    CREATE TABLE users (
      id INTEGER PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT DEFAULT 'staff',
      group_id INTEGER,
      is_active INTEGER DEFAULT 0,
      activation_token TEXT
    );
    CREATE TABLE transcripts (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL,
      image_url TEXT NOT NULL,
      transcript_text TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    INSERT INTO users (id, email, password, role, is_active)
    VALUES (1, 'existing@example.com', 'hash', 'staff', 1);
    INSERT INTO transcripts (id, user_id, image_url, transcript_text)
    VALUES (1, 1, 'https://example.com/scan.jpg', 'existing transcript');
  `);
  await legacyDb.close();

  try {
    const db = await initDB();
    const columns = await db.all<{ name: string; notnull: number }[]>(
      "PRAGMA table_info(transcripts)",
    );
    const imageUrlColumn = columns.find(
      (column) => column.name === "image_url",
    );
    const transcript = await db.get<{ image_url: string; transcript_text: string }>(
      "SELECT image_url, transcript_text FROM transcripts WHERE id = 1",
    );
    const attendanceTable = await db.get<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'attendance_records'",
    );
    const settingsTable = await db.get<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'attendance_settings'",
    );
    const notificationTable = await db.get<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'notifications'",
    );
    const userColumns = await db.all<{ name: string }[]>(
      "PRAGMA table_info(users)",
    );

    assert.equal(imageUrlColumn?.notnull, 0);
    assert.deepEqual(transcript, {
      image_url: "https://example.com/scan.jpg",
      transcript_text: "existing transcript",
    });
    assert.equal(attendanceTable?.name, "attendance_records");
    assert.equal(settingsTable?.name, "attendance_settings");
    assert.equal(notificationTable?.name, "notifications");
    assert.ok(userColumns.some((column) => column.name === "name"));
    assert.ok(userColumns.some((column) => column.name === "username"));
    assert.ok(userColumns.some((column) => column.name === "created_by"));

    await db.run(
      `INSERT INTO attendance_records
         (user_id, session_type, attendance_date, latitude, longitude,
          accuracy_meters, created_at)
       VALUES (1, 'check_in', '2026-12-03', -6.2, 106.8, 10, '2026-12-03T00:00:00.000Z')`,
    );
    await assert.rejects(
      db.run(
        `INSERT INTO attendance_records
           (user_id, session_type, attendance_date, latitude, longitude,
            accuracy_meters, created_at)
         VALUES (1, 'check_in', '2026-12-03', -6.2, 106.8, 10, '2026-12-03T01:00:00.000Z')`,
      ),
      /UNIQUE constraint failed/,
    );
    await db.run(
      `INSERT INTO users (id, name, username, email, password, role, is_active, created_by)
       VALUES (2, 'Staff', 'staff.one', 'staff.one@example.com', 'hash', 'staff', 0, 1)`,
    );
    await assert.rejects(
      db.run(
        `INSERT INTO users (name, username, email, password, role, is_active)
         VALUES ('Duplicate', 'STAFF.ONE', 'duplicate@example.com', 'hash', 'staff', 0)`,
      ),
      /UNIQUE constraint failed/,
    );

    await db.close();
  } finally {
    if (originalDatabasePath === undefined) {
      delete process.env.SQLITE_DB_PATH;
    } else {
      process.env.SQLITE_DB_PATH = originalDatabasePath;
    }

    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }

    rmSync(directory, { recursive: true, force: true });
  }
});
