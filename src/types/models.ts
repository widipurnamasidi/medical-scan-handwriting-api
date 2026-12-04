import { Request } from "express";

export type UserRole = "admin" | "staff";

export interface UserRow {
  id: number;
  name: string | null;
  username: string | null;
  email: string;
  password: string;
  role: UserRole;
  group_id: number | null;
  is_active: 0 | 1;
  activation_token: string | null;
  created_by: number | null;
}

export interface AdminUserRow {
  id: number;
  name: string | null;
  username: string | null;
  email: string;
  role: UserRole;
  group_id: number | null;
  is_active: 0 | 1;
  created_at?: string | null;
}

export interface NotificationRow {
  id: number;
  related_user_id: number | null;
  type: string;
  title: string;
  message: string;
  read_at: string | null;
  created_at: string;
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

export type AttendanceSession = "check_in" | "check_out";

export interface AttendanceSettingsRow {
  latitude: number | null;
  longitude: number | null;
  radius_meters: number;
}

export interface AttendanceRow {
  id: number;
  user_id: number;
  user_name: string | null;
  session_type: AttendanceSession;
  attendance_date: string;
  latitude: number;
  longitude: number;
  accuracy_meters: number;
  photo_url: string | null;
  note: string | null;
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
  username: string | null;
  email: string;
  role: UserRole;
  group_id: number | null;
  is_active: boolean;
}

export function toUserDTO(row: UserRow): UserDTO {
  return {
    id: row.id,
    name: row.name ?? null,
    username: row.username ?? null,
    email: row.email,
    role: row.role,
    group_id: row.group_id ?? null,
    is_active: row.is_active === 1,
  };
}
