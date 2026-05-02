import pg from "pg";
import type { DbConfig } from "../types.js";

export async function withPostgres<T>(config: DbConfig, fn: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    password: config.password,
    ssl: config.ssl
  });

  await client.connect();
  try {
    await client.query(`set search_path to ${quoteIdentifier(config.schema)}, public`);
    return await fn(client);
  } finally {
    await client.end();
  }
}

function quoteIdentifier(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}
