import initDB from "../src/database";
import bcrypt from "bcryptjs";

async function seed(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("The development seeder cannot be run in production.");
  }

  const db = await initDB();

  try {
    await db.exec("DELETE FROM users; DELETE FROM groups;");

    const groupResult = await db.run(
      "INSERT INTO groups (name, description) VALUES (?, ?)",
      ["Poli Umum", "Unit pemeriksaan medis umum"],
    );
    const adminHash = await bcrypt.hash("password123", 10);
    const staffHash = await bcrypt.hash("password123", 10);

    await db.run(
      `INSERT INTO users (name, email, password, role, group_id, is_active)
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

    console.log("✅ Seeder TypeScript berhasil dijalankan!");
  } finally {
    await db.close();
  }
}

seed().catch(console.error);
