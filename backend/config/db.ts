import { Pool } from 'pg';
import { DATABASE_URL } from './utils.js';

export const pool = new Pool({
  connectionString: DATABASE_URL,
});

export async function query(text: string, params?: any[]) {
  return pool.query(text, params);
}

export default async function connectDB() {
  try {
    const client = await pool.connect();
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS users (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_name VARCHAR(255) UNIQUE NOT NULL,
          full_name VARCHAR(255) NOT NULL,
          email VARCHAR(255) UNIQUE NOT NULL,
          password TEXT,
          avatar TEXT DEFAULT '',
          role VARCHAR(50) NOT NULL DEFAULT 'USER',
          refresh_token TEXT,
          forgot_password_token TEXT,
          forgot_password_expiry TIMESTAMPTZ,
          google_id VARCHAR(255) UNIQUE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      await client.query(`
        CREATE TABLE IF NOT EXISTS posts (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          author_name VARCHAR(255) NOT NULL,
          title TEXT NOT NULL,
          image_link TEXT NOT NULL,
          categories TEXT[] NOT NULL DEFAULT '{}',
          description TEXT NOT NULL,
          is_featured_post BOOLEAN NOT NULL DEFAULT FALSE,
          time_of_post TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE
        );
      `);

      console.log('PostgreSQL Database connected and tables verified.');
    } finally {
      client.release();
    }
  } catch (err: any) {
    console.error('PostgreSQL connection error:', err.message);
    process.exit(1);
  }
}
