import { cleanupExpired, ensureSchema, initDB, insertSecret, retrieveAndDeleteSecret } from "./db.ts";
import { hashToken } from "./crypto.ts";
import { generateToken, jsonResponse } from "./util.ts";
import {
  ALLOWED_TTLS,
  type CreateSecretRequest,
  type CreateSecretResponse,
  type ErrorResponse,
  type GetSecretResponse,
  MAX_CIPHERTEXT_LENGTH,
} from "./types.ts";

// Environment variables
const DATABASE_URL = Deno.env.get("DATABASE_URL");
const TOKEN_PEPPER = Deno.env.get("TOKEN_PEPPER");

if (!DATABASE_URL) {
  throw new Error("DATABASE_URL environment variable is required");
}

if (!TOKEN_PEPPER) {
  throw new Error("TOKEN_PEPPER environment variable is required");
}

// Initialize database
initDB(DATABASE_URL);
await ensureSchema();

// Start cleanup interval (every 5 minutes)
setInterval(() => {
  cleanupExpired();
}, 5 * 60 * 1000);

/**
 * Serve static files from /public
 */
async function serveStatic(pathname: string): Promise<Response | null> {
  // Map / to /index.html
  if (pathname === "/") {
    pathname = "/index.html";
  }

  // Map clean URLs to .html files
  const cleanUrlMap: Record<string, string> = {
    "/how-it-works": "/how-it-works.html",
    "/security": "/security.html",
    "/faq": "/faq.html",
    "/privacy": "/privacy.html",
    "/terms": "/terms.html",
    "/imprint": "/imprint.html",
  };

  if (cleanUrlMap[pathname]) {
    pathname = cleanUrlMap[pathname];
  }

  // Security: prevent directory traversal
  if (pathname.includes("..")) {
    return null;
  }

  // Allowed static files
  const allowedFiles = [
    "/index.html",
    "/styles.css",
    "/app.js",
    "/how-it-works.html",
    "/security.html",
    "/faq.html",
    "/privacy.html",
    "/terms.html",
    "/imprint.html",
    "/robots.txt",
    "/sitemap.xml",
    "/cookie-banner.js",
  ];
  
  if (!allowedFiles.includes(pathname)) {
    return null;
  }

  try {
    const filePath = `./public${pathname}`;
    const content = await Deno.readFile(filePath);

    // Determine content type
    let contentType = "application/octet-stream";
    if (pathname.endsWith(".html")) {
      contentType = "text/html; charset=utf-8";
    } else if (pathname.endsWith(".css")) {
      contentType = "text/css; charset=utf-8";
    } else if (pathname.endsWith(".js")) {
      contentType = "application/javascript; charset=utf-8";
    } else if (pathname.endsWith(".xml")) {
      contentType = "application/xml; charset=utf-8";
    } else if (pathname.endsWith(".txt")) {
      contentType = "text/plain; charset=utf-8";
    }

    return new Response(content, {
      headers: { "Content-Type": contentType },
    });
  } catch {
    return null;
  }
}

/**
 * POST /api/secrets
 */
async function handleCreateSecret(req: Request): Promise<Response> {
  try {
    const body: CreateSecretRequest = await req.json();

    // Validate ciphertext
    if (
      !body.ciphertext ||
      typeof body.ciphertext !== "string" ||
      body.ciphertext.length === 0 ||
      body.ciphertext.length > MAX_CIPHERTEXT_LENGTH
    ) {
      return jsonResponse({ error: "invalid ciphertext" } as ErrorResponse, 400);
    }

    // Validate TTL
    if (!ALLOWED_TTLS.includes(body.ttlSeconds)) {
      return jsonResponse({ error: "invalid ttl" } as ErrorResponse, 400);
    }

    // Generate token
    const token = generateToken();
    const tokenHash = await hashToken(token, TOKEN_PEPPER);

    // Calculate expiration
    const expiresAt = new Date(Date.now() + body.ttlSeconds * 1000);

    // Store secret
    await insertSecret(tokenHash, body.ciphertext, expiresAt);

    const response: CreateSecretResponse = {
      token,
      expiresAt: expiresAt.toISOString(),
    };

    return jsonResponse(response, 201);
  } catch (err) {
    console.error("Create secret error:", err instanceof Error ? err.message : "unknown");
    return jsonResponse({ error: "server error" } as ErrorResponse, 500);
  }
}

/**
 * GET /api/secrets/:token
 */
async function handleGetSecret(token: string): Promise<Response> {
  try {
    const tokenHash = await hashToken(token, TOKEN_PEPPER);
    const result = await retrieveAndDeleteSecret(tokenHash);

    if (!result) {
      return jsonResponse({ error: "not_found" } as ErrorResponse, 404);
    }

    const response: GetSecretResponse = {
      ciphertext: result.ciphertext,
      expiresAt: result.expiresAt.toISOString(),
    };

    return jsonResponse(response, 200);
  } catch (err) {
    console.error("Get secret error:", err instanceof Error ? err.message : "unknown");
    return jsonResponse({ error: "server error" } as ErrorResponse, 500);
  }
}

/**
 * Main HTTP handler
 */
async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const { pathname } = url;

  // API routes
  if (pathname.startsWith("/api/")) {
    if (pathname === "/api/secrets" && req.method === "POST") {
      return await handleCreateSecret(req);
    }

    const secretMatch = pathname.match(/^\/api\/secrets\/([^/]+)$/);
    if (secretMatch && req.method === "GET") {
      return await handleGetSecret(secretMatch[1]);
    }

    return jsonResponse({ error: "not_found" } as ErrorResponse, 404);
  }

  // Static files
  const staticResponse = await serveStatic(pathname);
  if (staticResponse) {
    return staticResponse;
  }

  return new Response("Not Found", { status: 404 });
}

// Start server
const port = 8000;
console.log(`Server running on http://localhost:${port}`);
Deno.serve({ port }, handler);
