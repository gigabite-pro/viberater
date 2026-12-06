// No logins: /api/join hands the device a random secret; every write sends it
// back as `x-vr-secret`. The DB only stores its sha256.
import { createHash, randomBytes } from "node:crypto";
import { sql, USER_COLS, type UserRow } from "./db";
import { HttpError } from "./http";

export function newDeviceSecret(): { secret: string; hash: string } {
  const secret = randomBytes(24).toString("base64url");
  return { secret, hash: hashSecret(secret) };
}

export function hashSecret(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}

export async function requireUser(req: Request): Promise<UserRow> {
  const secret = req.headers.get("x-vr-secret");
  if (!secret) throw new HttpError(401, "missing_secret");
  const [user] = await sql<UserRow[]>`
    select ${USER_COLS} from users where device_secret_hash = ${hashSecret(secret)}`;
  if (!user) throw new HttpError(401, "unknown_device");
  return user;
}
