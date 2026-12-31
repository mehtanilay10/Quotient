import { NextResponse } from "next/server";
import { z } from "zod";
import { rateLimit } from "@/lib/rateLimit";
import { AuthError, DatabaseError, ValidationError, logError } from "@/lib/errorHandler";
import { signMobileToken, verifyGoogleIdToken } from "@/lib/mobileAuth";
import { getOrCreateUser, prisma } from "@/lib/prisma";

const GoogleMobileAuthSchema = z.object({
  idToken: z.string().min(1).max(8192),
});

export async function POST(request: Request): Promise<NextResponse> {
  const limitResult = await rateLimit(request, {
    limit: 20,
    windowMs: 60_000,
    label: "mobile-auth-google",
  });
  if (!limitResult.allowed) {
    return NextResponse.json(
      { code: "RATE_LIMITED", message: "Too many requests. Please try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(Math.ceil((limitResult.retryAfterMs ?? 1000) / 1000)) },
      }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    const error = new ValidationError("Invalid auth payload");
    logError("mobileAuth:google", error);
    return NextResponse.json(
      { code: error.code, message: error.message },
      { status: error.statusCode }
    );
  }

  const parsed = GoogleMobileAuthSchema.safeParse(rawBody);
  if (!parsed.success) {
    const error = new ValidationError("Invalid auth payload");
    return NextResponse.json(
      { code: error.code, message: error.message, details: parsed.error.issues },
      { status: error.statusCode }
    );
  }

  const identity = await verifyGoogleIdToken(parsed.data.idToken);
  if (!identity) {
    const error = new AuthError("Invalid Google ID token");
    logError("mobileAuth:google", error);
    return NextResponse.json(
      { code: error.code, message: error.message },
      { status: error.statusCode }
    );
  }

  try {
    const existing = await prisma.user.findUnique({
      where: { email: identity.email },
      select: { id: true },
    });

    const databaseUser = await getOrCreateUser({
      id: existing?.id ?? crypto.randomUUID(),
      email: identity.email,
      name: identity.name,
      image: identity.image,
    });

    if (!databaseUser) {
      const error = new AuthError("Unable to resolve user");
      return NextResponse.json(
        { code: error.code, message: error.message },
        { status: error.statusCode }
      );
    }

    const { token, expiresAt } = await signMobileToken({
      id: databaseUser.id,
      email: databaseUser.email,
      name: databaseUser.name,
      image: databaseUser.image,
    });

    return NextResponse.json({
      token,
      expiresAt,
      user: {
        id: databaseUser.id,
        email: databaseUser.email,
        name: databaseUser.name,
        image: databaseUser.image,
      },
    });
  } catch (error) {
    const dbError = new DatabaseError("Failed to authenticate mobile user", error);
    logError("mobileAuth:google", dbError);
    return NextResponse.json(
      { code: dbError.code, message: dbError.message },
      { status: dbError.statusCode }
    );
  }
}
