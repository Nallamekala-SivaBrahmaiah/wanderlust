import JWT from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { query } from '../config/db.js';
import { ACCESS_TOKEN_EXPIRES_IN, JWT_SECRET, REFRESH_TOKEN_EXPIRES_IN } from '../config/utils.js';
import { Role } from '../types/role-type.js';

export interface UserData {
  _id: string;
  id: string;
  userName: string;
  fullName: string;
  email: string;
  password?: string;
  avatar: string;
  role: string;
  posts?: string[];
  refreshToken?: string | null;
  forgotPasswordToken?: string | null;
  forgotPasswordExpiry?: Date | null;
  googleId?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

function mapUserRow(row: any, includePassword = false): UserData {
  const user: UserData = {
    _id: row.id,
    id: row.id,
    userName: row.user_name,
    fullName: row.full_name,
    email: row.email,
    avatar: row.avatar || '',
    role: row.role,
    posts: row.posts || [],
    refreshToken: row.refresh_token || '',
    forgotPasswordToken: row.forgot_password_token || null,
    forgotPasswordExpiry: row.forgot_password_expiry || null,
    googleId: row.google_id || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  if (includePassword) {
    user.password = row.password || undefined;
  }
  return user;
}

export async function isPasswordCorrect(
  plainPassword: string,
  hashedPassword?: string
): Promise<boolean> {
  if (!hashedPassword) return false;
  return bcrypt.compare(plainPassword, hashedPassword);
}

export function generateAccessToken(
  user: Pick<UserData, '_id' | 'userName' | 'email' | 'role'>
): string {
  return JWT.sign(
    {
      _id: user._id,
      id: user._id,
      username: user.userName,
      email: user.email,
      role: user.role,
    },
    JWT_SECRET,
    {
      expiresIn: ACCESS_TOKEN_EXPIRES_IN,
    }
  );
}

export function generateRefreshToken(
  user: Pick<UserData, '_id' | 'userName' | 'email' | 'role'>
): string {
  return JWT.sign(
    {
      _id: user._id,
      id: user._id,
      username: user.userName,
      email: user.email,
      role: user.role,
    },
    JWT_SECRET,
    {
      expiresIn: REFRESH_TOKEN_EXPIRES_IN,
    }
  );
}

export async function generateResetToken(userId: string): Promise<string> {
  const resetToken = crypto.randomBytes(20).toString('hex');
  const hashedToken = crypto.createHash('sha256').update(resetToken).digest('hex');
  const expiry = new Date(Date.now() + 15 * 60 * 1000);
  await query(
    `UPDATE users SET forgot_password_token = $1, forgot_password_expiry = $2, updated_at = NOW() WHERE id = $3`,
    [hashedToken, expiry, userId]
  );
  return resetToken;
}

const EMAIL_REGEX =
  /^[a-z0-9!#$%&'+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;
const PASSWORD_REGEX = /^(?=.*?[A-Z])(?=.*?[a-z])(?=.*?[0-9])(?=.*?[#?!@$%^&*-]).{8,}$/;

export function validateUserInput(input: {
  userName?: string;
  fullName?: string;
  email?: string;
  password?: string;
}): string[] {
  const errors: string[] = [];
  if (!input.userName || !input.userName.trim()) {
    errors.push('Username is required');
  }
  if (!input.fullName || input.fullName.trim().length < 3) {
    errors.push('Name must be at least 3 characters');
  } else if (input.fullName.trim().length > 15) {
    errors.push('Name should be less than 15 characters');
  }
  if (!input.email || !EMAIL_REGEX.test(input.email.trim())) {
    errors.push('Please enter a valid email address');
  }
  if (input.password !== undefined) {
    if (input.password.length < 8) {
      errors.push('Password must be at least 8 characters');
    } else if (!PASSWORD_REGEX.test(input.password)) {
      errors.push(
        'Password must contain at least one uppercase, one lowercase, one digit, and one special character'
      );
    }
  }
  return errors;
}

export async function findUserById(id: string, includePassword = false): Promise<UserData | null> {
  const result = await query(`SELECT * FROM users WHERE id = $1 LIMIT 1`, [id]);
  if (result.rows.length === 0) return null;
  return mapUserRow(result.rows[0], includePassword);
}

export async function findUserByEmailOrUsername(
  emailOrUsername: string,
  includePassword = false
): Promise<UserData | null> {
  const normalized = emailOrUsername.trim().toLowerCase();
  const result = await query(
    `SELECT * FROM users WHERE LOWER(email) = $1 OR LOWER(user_name) = $1 LIMIT 1`,
    [normalized]
  );
  if (result.rows.length === 0) return null;
  return mapUserRow(result.rows[0], includePassword);
}

export async function findUserByUsername(userName: string): Promise<UserData | null> {
  const result = await query(`SELECT * FROM users WHERE LOWER(user_name) = $1 LIMIT 1`, [
    userName.trim().toLowerCase(),
  ]);
  if (result.rows.length === 0) return null;
  return mapUserRow(result.rows[0]);
}

export async function findUserByEmail(email: string): Promise<UserData | null> {
  const result = await query(`SELECT * FROM users WHERE LOWER(email) = $1 LIMIT 1`, [
    email.trim().toLowerCase(),
  ]);
  if (result.rows.length === 0) return null;
  return mapUserRow(result.rows[0]);
}

export async function findUserByGoogleId(googleId: string): Promise<UserData | null> {
  const result = await query(`SELECT * FROM users WHERE google_id = $1 LIMIT 1`, [googleId]);
  if (result.rows.length === 0) return null;
  return mapUserRow(result.rows[0]);
}

export async function createUser(data: {
  userName: string;
  fullName: string;
  email: string;
  password?: string;
  avatar?: string;
  role?: string;
  googleId?: string;
  refreshToken?: string;
}): Promise<UserData> {
  const hashedPassword = data.password ? await bcrypt.hash(data.password, 10) : null;
  const result = await query(
    `INSERT INTO users (user_name, full_name, email, password, avatar, role, google_id, refresh_token)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [
      data.userName.trim().toLowerCase(),
      data.fullName.trim(),
      data.email.trim(),
      hashedPassword,
      data.avatar || '',
      data.role || Role.User,
      data.googleId || null,
      data.refreshToken || null,
    ]
  );
  return mapUserRow(result.rows[0], false);
}

export async function updateUserRefreshToken(userId: string, refreshToken: string): Promise<void> {
  await query(`UPDATE users SET refresh_token = $1, updated_at = NOW() WHERE id = $2`, [
    refreshToken,
    userId,
  ]);
}

export async function findAllUsers(): Promise<
  Array<{ _id: string; fullName: string; role: string; email: string }>
> {
  const result = await query(
    `SELECT id, full_name, role, email FROM users ORDER BY created_at DESC`
  );
  return result.rows.map((row) => ({
    _id: row.id,
    fullName: row.full_name,
    role: row.role,
    email: row.email,
  }));
}

export async function updateUserRole(userId: string, role: string): Promise<UserData | null> {
  const result = await query(
    `UPDATE users SET role = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
    [role, userId]
  );
  if (result.rows.length === 0) return null;
  return mapUserRow(result.rows[0]);
}

export async function deleteUserById(userId: string): Promise<UserData | null> {
  const result = await query(`DELETE FROM users WHERE id = $1 RETURNING *`, [userId]);
  if (result.rows.length === 0) return null;
  return mapUserRow(result.rows[0]);
}

export default {
  findById: findUserById,
  findByEmailOrUsername: findUserByEmailOrUsername,
  findByUsername: findUserByUsername,
  findByEmail: findUserByEmail,
  findByGoogleId: findUserByGoogleId,
  create: createUser,
  updateRefreshToken: updateUserRefreshToken,
  findAll: findAllUsers,
  updateRole: updateUserRole,
  deleteById: deleteUserById,
  isPasswordCorrect,
  generateAccessToken,
  generateRefreshToken,
  generateResetToken,
  validateUserInput,
};
