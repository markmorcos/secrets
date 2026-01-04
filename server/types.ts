// Allowed TTL values in seconds
export const ALLOWED_TTLS = [3600, 86400, 604800] as const;
export type AllowedTTL = typeof ALLOWED_TTLS[number];

// Max ciphertext length
export const MAX_CIPHERTEXT_LENGTH = 65536;

// Request/response types
export interface CreateSecretRequest {
  ciphertext: string;
  ttlSeconds: number;
}

export interface CreateSecretResponse {
  token: string;
  expiresAt: string;
}

export interface GetSecretResponse {
  ciphertext: string;
  expiresAt: string;
}

export interface ErrorResponse {
  error: string;
}

// Database row
export interface SecretRow {
  id: string;
  token_hash: string;
  ciphertext: string;
  expires_at: Date;
  created_at: Date;
}
