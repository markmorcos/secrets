import { Pool } from "https://deno.land/x/postgres@v0.17.0/mod.ts";
import type { SecretRow } from "./types.ts";

let pool: Pool;

/**
 * Initialize the database connection pool
 */
export function initDB(databaseUrl: string): void {
  pool = new Pool(databaseUrl, 3, true);
}

/**
 * Get the pool instance
 */
export function getPool(): Pool {
  if (!pool) {
    throw new Error("Database not initialized");
  }
  return pool;
}

/**
 * Ensure the database schema exists (idempotent)
 */
export async function ensureSchema(): Promise<void> {
  const client = await pool.connect();
  try {
    const schemaSQL = await Deno.readTextFile("./sql/001_init.sql");
    await client.queryArray(schemaSQL);
  } finally {
    client.release();
  }
}

/**
 * Insert a new secret
 */
export async function insertSecret(
  tokenHash: string,
  ciphertext: string,
  expiresAt: Date,
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.queryArray(
      "INSERT INTO secrets (token_hash, ciphertext, expires_at) VALUES ($1, $2, $3)",
      [tokenHash, ciphertext, expiresAt],
    );
  } finally {
    client.release();
  }
}

/**
 * Retrieve and delete a secret atomically
 * Returns null if not found or expired
 */
export async function retrieveAndDeleteSecret(
  tokenHash: string,
): Promise<{ ciphertext: string; expiresAt: Date } | null> {
  const client = await pool.connect();
  try {
    const result = await client.queryObject<SecretRow>(
      `DELETE FROM secrets 
       WHERE token_hash = $1 AND expires_at > now() 
       RETURNING ciphertext, expires_at`,
      [tokenHash],
    );

    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];
    return {
      ciphertext: row.ciphertext,
      expiresAt: row.expires_at,
    };
  } finally {
    client.release();
  }
}

/**
 * Delete all expired secrets
 */
export async function cleanupExpired(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.queryArray("DELETE FROM secrets WHERE expires_at <= now()");
  } catch (err) {
    console.warn("Cleanup failed:", err instanceof Error ? err.message : "unknown error");
  } finally {
    client.release();
  }
}
