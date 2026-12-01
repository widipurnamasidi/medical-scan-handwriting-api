import { Request } from "express";

export type UserRole = "admin" | "staff";

export interface UserRow {
  id: number;
  name: string | null;
  email: string;
  password: string;
  role: UserRole;
  group_id: number | null;
  is_active: 0 | 1;
  activation_token: string | null;
}

export interface GroupRow {
  id: number;
  name: string;
  description: string | null;
  created_at: string;
}

export interface TranscriptRow {
  id: number;
  user_id: number;
  image_url: string | null;
  transcript_text: string;
  created_at: string;
}

export interface JwtUserPayload {
  id: number;
  email: string;
  role: UserRole;
}

export interface AuthenticatedRequest extends Request {
  user?: JwtUserPayload;
}

export interface UserDTO {
  id: number;
  name: string | null;
  email: string;
  role: UserRole;
  group_id: number | null;
  is_active: boolean;
}

export function toUserDTO(row: UserRow): UserDTO {
  return {
    id: row.id,
    name: row.name ?? null,
    email: row.email,
    role: row.role,
    group_id: row.group_id ?? null,
    is_active: row.is_active === 1,
  };
}
