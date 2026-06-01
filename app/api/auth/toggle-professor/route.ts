// app/api/auth/toggle-professor/route.ts
import { NextResponse, type NextRequest } from "next/server";
import { adminDb } from "@/lib/firebaseAdmin";
import { requireUwUser } from "@/lib/serverAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GRADER_EMAILS = new Set(["pisan@uw.edu", "hyoyook@uw.edu", "alsitu@uw.edu", "bennetto@uw.edu"]);
const USERS_COLLECTION = "users";

export async function POST(req: NextRequest) {
    const authResult = await requireUwUser(req);
    if (!authResult.ok) return authResult.response;

    const { decoded, email } = authResult;

    // Only the designated grader account can use this toggle
    if (!GRADER_EMAILS.has(email)) {
        return NextResponse.json({ error: "Not authorized." }, { status: 403 });
    }

    const { isProfessor } = await req.json() as { isProfessor: boolean };

    await adminDb.collection(USERS_COLLECTION).doc(decoded.uid).update({ isProfessor });

    return NextResponse.json({ ok: true, isProfessor });
}
