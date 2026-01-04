# Secrets

A YoPass-like "send once secret" application with client-side encryption, deployed on Raspberry Pi k3s.

**Live at:** https://secrets.morcos.tech

## Features

- **Client-side encryption**: Secrets are encrypted in the browser using AES-256-GCM. The server never sees plaintext.
- **One-time retrieval**: Each secret can only be viewed once. After retrieval, it's permanently deleted.
- **Auto-expiry**: Choose from 1 hour, 1 day, or 1 week expiration times.
- **Fragment-based links**: Decryption keys are stored in URL fragments (`#/s/:token/:key`), never sent to the server.
- **Zero knowledge**: The server stores only encrypted ciphertext and token hashes with pepper.

## Architecture

### Tech Stack
- **Runtime**: Deno 2
- **Database**: PostgreSQL (external)
- **Frontend**: Vanilla HTML/CSS/JavaScript with Web Crypto API
- **Deployment**: Kubernetes (k3s) with custom Helm-style deployment.yaml

### Security Model

1. **Token generation**: 32 random bytes, base64url encoded
2. **Token storage**: Server stores `sha256(token + TOKEN_PEPPER)`, never the raw token
3. **Encryption**: Client generates 32-byte AES-256-GCM key, encrypts secret
4. **Link format**: `https://secrets.morcos.tech/#/s/<token>/<key>`
   - Token: used to retrieve ciphertext from server
   - Key: used by client to decrypt (never sent to server due to fragment)
5. **One-time read**: Atomic DELETE + RETURN ensures single retrieval
6. **TTL enforcement**: Secrets auto-delete after chosen time period

### Routes

**Static:**
- `GET /` → [public/index.html](public/index.html)
- `GET /styles.css` → static CSS
- `GET /app.js` → static JavaScript

**API:**
- `POST /api/secrets` → Create encrypted secret
- `GET /api/secrets/:token` → Retrieve and delete secret

## Local Development

### Prerequisites
- Deno 2.x
- PostgreSQL database
- Environment variables:
  - `DATABASE_URL`: PostgreSQL connection string
  - `TOKEN_PEPPER`: Secret value for token hashing (32+ random bytes, base64)

### Setup

1. **Clone and install**:
   ```bash
   git clone <repo>
   cd secrets
   ```

2. **Set environment variables**:
   ```bash
   export DATABASE_URL="postgresql://user:pass@localhost:5432/secrets?sslmode=disable"
   export TOKEN_PEPPER="$(openssl rand -base64 32)"
   ```

3. **Initialize database** (if not using auto-init):
   ```bash
   psql "$DATABASE_URL" -f sql/001_init.sql
   ```

4. **Run development server**:
   ```bash
   deno task dev
   ```

   Visit http://localhost:8000

### How It Works

#### Creating a Secret
1. User enters secret in browser
2. Browser generates random 32-byte AES key
3. Browser encrypts secret with AES-256-GCM
4. Browser sends ciphertext to `POST /api/secrets` with TTL
5. Server generates token, computes `token_hash = sha256(token + pepper)`
6. Server stores `{token_hash, ciphertext, expires_at}`
7. Server returns `{token, expiresAt}`
8. Browser constructs link: `#/s/<token>/<key>` and displays to user

#### Revealing a Secret
1. User opens link `#/s/<token>/<key>`
2. Browser parses token and key from fragment (key never sent to server)
3. Browser fetches `GET /api/secrets/<token>`
4. Server computes `token_hash`, performs atomic DELETE...RETURNING
5. Server returns ciphertext (or 404 if not found/expired/already viewed)
6. Browser decrypts ciphertext using key from fragment
7. Browser displays plaintext secret

## Deployment

### Database Provisioning

The deployment requires a PostgreSQL database with dedicated user and database. Use the provisioning script:

```bash
export APP_DATABASE_URL_TEMPLATE='postgresql://__USER__:__PASS__@db.infrastructure.svc.cluster.local:5432/__DB__?sslmode=require'

./scripts/01_provision_namespace_and_secrets.sh
```

This script:
1. Creates `secrets` namespace
2. Reads admin DATABASE_URL from `infrastructure/database-secret`
3. Generates DB password and TOKEN_PEPPER
4. Creates database and user via [scripts/02_db_bootstrap.sql](scripts/02_db_bootstrap.sql)
5. Grants permissions via [scripts/03_db_user_grants.sql](scripts/03_db_user_grants.sql)
6. Creates Kubernetes secrets:
   - `secrets/database-secret` with `DATABASE_URL`
   - `secrets/token-secret` with `TOKEN_PEPPER`

### Build and Push Image

```bash
docker build -t ghcr.io/markmorcos/secrets:latest .
docker push ghcr.io/markmorcos/secrets:latest
```

### Deploy to Kubernetes

```bash
# Apply your Helm-style deployment.yaml via your pipeline
kubectl apply -f deployment.yaml
```

The [deployment.yaml](deployment.yaml) configures:
- Service on port 8000
- Ingress at `secrets.morcos.tech`
- Environment variables from Kubernetes secrets
- Image: `ghcr.io/markmorcos/secrets`

### Verification

```bash
kubectl get pods -n secrets
kubectl logs -n secrets -l app=secrets
```

## API Reference

### POST /api/secrets

Create a new encrypted secret.

**Request:**
```json
{
  "ciphertext": "base64url-encoded-encrypted-data",
  "ttlSeconds": 3600 | 86400 | 604800
}
```

**Response (201):**
```json
{
  "token": "base64url-token",
  "expiresAt": "2026-01-05T12:00:00.000Z"
}
```

**Errors:**
- `400`: Invalid ciphertext or TTL
- `500`: Server error

### GET /api/secrets/:token

Retrieve and delete a secret (one-time operation).

**Response (200):**
```json
{
  "ciphertext": "base64url-encoded-encrypted-data",
  "expiresAt": "2026-01-05T12:00:00.000Z"
}
```

**Response (404):**
```json
{
  "error": "not_found"
}
```

Secret not found means it either:
- Never existed
- Already been viewed
- Expired

## Security Notes

### Client-Side Encryption
- **Algorithm**: AES-256-GCM
- **Key**: 32 random bytes generated in browser
- **Ciphertext format**: `version(1) || iv(12) || encrypted_data_with_tag`
- All crypto happens in browser via Web Crypto API

### Token Security
- Tokens are 32 random bytes (base64url encoded)
- Server stores `token_hash = sha256(token + TOKEN_PEPPER)`
- `TOKEN_PEPPER` is a server-side secret stored in Kubernetes Secret
- Never log tokens or ciphertext

### Limits
- Max plaintext size: 32 KB (32,768 bytes UTF-8)
- Max ciphertext accepted by API: 65,536 characters
- TTL options: 1 hour (3600s), 1 day (86400s), 1 week (604800s)
- Rate limiting should be handled by ingress/Cloudflare

### In-Process Cleanup
- Every 5 minutes, server deletes expired secrets
- Cleanup failures are logged but don't crash the server

## File Structure

```
secrets/
├── public/
│   ├── index.html          # SEO-friendly landing + reveal UI
│   ├── styles.css          # Dark theme styles
│   └── app.js              # Client crypto + hash router
├── server/
│   ├── main.ts             # HTTP server + routing + cleanup
│   ├── db.ts               # Database connection + CRUD
│   ├── crypto.ts           # Token hashing
│   ├── util.ts             # Base64url + helpers
│   └── types.ts            # TypeScript types + constants
├── sql/
│   └── 001_init.sql        # Database schema
├── scripts/
│   ├── 01_provision_namespace_and_secrets.sh
│   ├── 02_db_bootstrap.sql
│   └── 03_db_user_grants.sql
├── deployment.yaml         # Kubernetes deployment config
├── Dockerfile              # Container image
├── deno.json               # Deno tasks + config
└── README.md
```

## License

MIT
