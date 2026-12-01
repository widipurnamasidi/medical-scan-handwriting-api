import { Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { AuthenticatedRequest, JwtUserPayload, UserRole } from "../types/models";
import { getJwtSecret } from "../utils/jwtSecret";

export const verifyToken = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    res.status(401).json({ message: "Token autentikasi tidak ditemukan." });
    return;
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret()) as JwtUserPayload;
    req.user = decoded;
    next();
  } catch {
    res.status(403).json({ message: "Token tidak valid atau kedaluwarsa." });
  }
};

export const authorizeRoles = (...allowedRoles: UserRole[]) => {
  return (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): void => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        message: "Anda tidak memiliki hak akses untuk fitur ini.",
      });
      return;
    }
    next();
  };
};
