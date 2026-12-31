import { NextResponse } from "next/server";
import { createApiAuthHandler } from "@/lib/authMiddleware";

export const GET = createApiAuthHandler(async (databaseUser) => {
  return NextResponse.json({
    user: {
      id: databaseUser.id,
      email: databaseUser.email,
      name: databaseUser.name,
      image: databaseUser.image,
    },
  });
});
