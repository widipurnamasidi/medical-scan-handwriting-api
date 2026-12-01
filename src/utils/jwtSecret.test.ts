import assert from "node:assert/strict";
import { test } from "node:test";
import { getJwtSecret } from "./jwtSecret";

test("production requires an explicitly configured JWT secret", () => {
  const originalSecret = process.env.JWT_SECRET;
  const originalNodeEnv = process.env.NODE_ENV;

  delete process.env.JWT_SECRET;
  process.env.NODE_ENV = "production";

  try {
    assert.throws(getJwtSecret, /JWT_SECRET must be configured/);
  } finally {
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalSecret;
    }

    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
  }
});
