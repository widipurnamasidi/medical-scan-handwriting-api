import sqlite3 from "sqlite3";
import { open, Database } from "sqlite";
import path from "path";
import bcrypt from "bcryptjs";

let dbInstance: Database | null = null;
let dbInitPromise: Promise<Database> | null = null;

function resolveDatabasePath(): string {
  if (process.env.SQLITE_DB_PATH) {
    return process.env.SQLITE_DB_PATH;
  }
  if (process.env.VERCEL === "1" || process.env.VERCEL_ENV) {
    return "/tmp/inventaris.sqlite";
  }
  return path.join(__dirname, "..", "inventaris.sqlite");
}

async function seedDefaultDataIfEmpty(db: Database): Promise<void> {
  const existingUser = await db.get<{ count: number }>(
    "SELECT COUNT(*) as count FROM users",
  );
  if (existingUser && existingUser.count > 0) {
    return;
  }

  const productionAdminEmail = process.env.INITIAL_ADMIN_EMAIL;
  const productionAdminPassword = process.env.INITIAL_ADMIN_PASSWORD;
  if (process.env.NODE_ENV === "production") {
    if (
      !productionAdminEmail ||
      !productionAdminPassword ||
      productionAdminPassword.length < 16
    ) {
      throw new Error(
        "Set INITIAL_ADMIN_EMAIL and a 16-character INITIAL_ADMIN_PASSWORD before starting with an empty production database.",
      );
    }

    await db.run(
      `INSERT INTO users (name, email, password, role, group_id, is_active)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        "Admin",
        productionAdminEmail,
        await bcrypt.hash(productionAdminPassword, 12),
        "admin",
        null,
        1,
      ],
    );
    return;
  }

  const groupResult = await db.run(
    "INSERT OR IGNORE INTO groups (name, description) VALUES (?, ?)",
    ["Poli Umum", "Unit pemeriksaan medis umum"],
  );

  const adminHash = await bcrypt.hash("password123", 10);
  const staffHash = await bcrypt.hash("password123", 10);

  await db.run(
    `INSERT OR IGNORE INTO users (name, email, password, role, group_id, is_active)
     VALUES (?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?)`,
    [
      "Admin",
      "admin@inventaris.com",
      adminHash,
      "admin",
      null,
      1,
      "Staf Medis",
      "staf@inventaris.com",
      staffHash,
      "staff",
      groupResult.lastID ?? null,
      1,
    ],
  );
}

export async function initDB(): Promise<Database> {
  if (dbInstance) {
    return dbInstance;
  }
  if (dbInitPromise) {
    return dbInitPromise;
  }

  dbInitPromise = (async () => {
    const db = await open({
      filename: resolveDatabasePath(),
      driver: sqlite3.Database,
    });

    await db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA journal_mode = WAL;

      CREATE TABLE IF NOT EXISTS groups (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL,
        description TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT DEFAULT 'staff',
        group_id INTEGER,
        is_active INTEGER DEFAULT 0,
        activation_token TEXT,
        FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE SET NULL
      );

      CREATE TABLE IF NOT EXISTS transcripts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        image_url TEXT,
        transcript_text TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
    `);

    const transcriptColumns = await db.all<
      { name: string; notnull: number }[]
    >("PRAGMA table_info(transcripts)");
    const imageUrlColumn = transcriptColumns.find(
      (column) => column.name === "image_url",
    );
    if (imageUrlColumn?.notnull === 1) {
      await db.exec("BEGIN IMMEDIATE");
      try {
        await db.exec(`
          ALTER TABLE transcripts RENAME TO transcripts_legacy;
          CREATE TABLE transcripts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            image_url TEXT,
            transcript_text TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
          );
          INSERT INTO transcripts (id, user_id, image_url, transcript_text, created_at)
          SELECT id, user_id, image_url, transcript_text, created_at
          FROM transcripts_legacy;
          DROP TABLE transcripts_legacy;
        `);
        await db.exec("COMMIT");
      } catch (error) {
        await db.exec("ROLLBACK");
        throw error;
      }
    }

    await seedDefaultDataIfEmpty(db);
    dbInstance = db;
    return db;
  })();

  try {
    return await dbInitPromise;
  } catch (err) {
    dbInitPromise = null;
    throw err;
  }
}

export default initDB;
