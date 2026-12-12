import { AppError } from "./appError.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

export function requireValidUuid(value: unknown, fieldName: string): string {
  if (!isValidUuid(value)) {
    throw new AppError(400, `A valid ${fieldName} UUID is required.`);
  }
  return value.trim();
}
