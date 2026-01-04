import { base64UrlEncode } from "./util.ts";

/**
 * Compute SHA-256 hash of input and return as base64url
 */
export async function sha256Base64Url(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return base64UrlEncode(new Uint8Array(hashBuffer));
}

/**
 * Compute token_hash = sha256(token + pepper)
 */
export async function hashToken(token: string, pepper: string): Promise<string> {
  return await sha256Base64Url(token + pepper);
}
