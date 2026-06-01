// app/api/auth/review-eligibility/route.ts
import { NextResponse, type NextRequest } from "next/server";

import { adminDb } from "@/lib/firebaseAdmin";
import { requireUwUser } from "@/lib/serverAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const USERS_COLLECTION = "users";

export async function GET(req: NextRequest) {
  const authResult = await requireUwUser(req);
  if (!authResult.ok) return authResult.response;

  const { decoded } = authResult;

  const userSnap = await adminDb.collection(USERS_COLLECTION).doc(decoded.uid).get();
  const isProfessor = userSnap.exists ? (userSnap.data()?.isProfessor ?? false) : false;

  if (isProfessor) {
    return NextResponse.json(
      { canWriteReviews: false, reason: "professor_accounts_cannot_review" },
      { status: 200, headers: { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" } },
    );
  }

  return NextResponse.json(
    { canWriteReviews: true },
    { status: 200, headers: { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" } },
  );
}
