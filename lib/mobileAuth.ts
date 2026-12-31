import { createRemoteJWKSet, jwtVerify, SignJWT } from "jose";
import type { AuthUser } from "@/lib/prisma";

const MOBILE_JWT_ISSUER = "quotient";
const MOBILE_JWT_AUDIENCE = "quotient-mobile";
const MOBILE_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

const GOOGLE_JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

function getJwtSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("AUTH_SECRET is not configured");
  }
  return new TextEncoder().encode(secret);
}

function getAllowedGoogleAudiences(): string[] {
  const audiences = [process.env.AUTH_GOOGLE_ID, process.env.AUTH_GOOGLE_ANDROID_CLIENT_ID].filter(
    (value): value is string => Boolean(value && value.trim())
  );

  if (audiences.length === 0) {
    throw new Error("AUTH_GOOGLE_ID is not configured");
  }
  return audiences;
}

export interface VerifiedGoogleIdentity {
  googleSub: string;
  email: string;
  name: string | null;
  image: string | null;
}

/**
 * Verifies a Google ID token issued to Android Credential Manager or Google Sign-In
 * against Google's public JWKS and configured OAuth client IDs.
 */
export async function verifyGoogleIdToken(idToken: string): Promise<VerifiedGoogleIdentity | null> {
  try {
    const audiences = getAllowedGoogleAudiences();
    const { payload } = await jwtVerify(idToken, GOOGLE_JWKS, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: audiences,
    });

    const email = typeof payload.email === "string" ? payload.email.trim() : "";
    const emailVerified = payload.email_verified === true;
    const sub = typeof payload.sub === "string" ? payload.sub : "";

    if (!email || !emailVerified || !sub) {
      return null;
    }

    return {
      googleSub: sub,
      email,
      name: typeof payload.name === "string" ? payload.name : null,
      image: typeof payload.picture === "string" ? payload.picture : null,
    };
  } catch {
    return null;
  }
}

export interface SignedMobileToken {
  token: string;
  expiresAt: string;
}

/**
 * Issues a signed HS256 JWT for authenticated mobile API calls.
 */
export async function signMobileToken(user: {
  id: string;
  email: string | null;
  name: string | null;
  image: string | null;
}): Promise<SignedMobileToken> {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const expSeconds = nowSeconds + MOBILE_TOKEN_TTL_SECONDS;

  const token = await new SignJWT({
    email: user.email,
    name: user.name,
    image: user.image,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(MOBILE_JWT_ISSUER)
    .setAudience(MOBILE_JWT_AUDIENCE)
    .setSubject(user.id)
    .setIssuedAt(nowSeconds)
    .setExpirationTime(expSeconds)
    .sign(getJwtSecret());

  return {
    token,
    expiresAt: new Date(expSeconds * 1000).toISOString(),
  };
}

/**
 * Verifies a mobile Bearer JWT and extracts the authenticated user claims.
 */
export async function verifyMobileToken(token: string): Promise<AuthUser | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), {
      issuer: MOBILE_JWT_ISSUER,
      audience: MOBILE_JWT_AUDIENCE,
      algorithms: ["HS256"],
    });

    if (typeof payload.sub !== "string" || !payload.sub) {
      return null;
    }

    return {
      id: payload.sub,
      email: typeof payload.email === "string" ? payload.email : null,
      name: typeof payload.name === "string" ? payload.name : null,
      image: typeof payload.image === "string" ? payload.image : null,
    };
  } catch {
    return null;
  }
}

/**
 * Extracts a Bearer token from an Authorization header if present.
 */
export function extractBearerToken(request: Request): string | null {
  const authHeader = request.headers.get("authorization");
  if (!authHeader) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  return match ? match[1].trim() : null;
}
