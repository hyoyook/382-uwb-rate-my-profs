import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./firebaseAdmin";

export const USERS_COLLECTION = "users";
const PROFESSORS_COLLECTION = "professors";

// Accounts that use the dashboard toggle instead of auto-detection.
// Default to isProfessor: true (blocked) on sign-in; toggle off to allow reviews.
const GRADER_EMAILS = new Set([
  "pisan@uw.edu",
  "hyoyook@uw.edu",
  "alsitu@uw.edu",
  "bennetto@uw.edu",
]);

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string | null;
  photoURL: string | null;
}

async function checkIsProfessor(email: string): Promise<boolean> {
  // Grader account always resets to true (blocked) on sign-in;
  // they use the dashboard toggle to temporarily allow review writing.
  if (GRADER_EMAILS.has(email)) return true;

  const normalized = email.trim().toLowerCase();

  const exactSnap = await adminDb
    .collection(PROFESSORS_COLLECTION)
    .where("email", "==", email)
    .limit(1)
    .get();
  if (!exactSnap.empty) return true;

  if (normalized !== email) {
    const normalizedSnap = await adminDb
      .collection(PROFESSORS_COLLECTION)
      .where("email", "==", normalized)
      .limit(1)
      .get();
    if (!normalizedSnap.empty) return true;
  }

  return false;
}

/**
 * Server-side: create the user document on first sign-in, or refresh
 * lastLoginAt on subsequent sign-ins. Sets isProfessor based on professors
 * collection — except pisan@uw.edu which always resets to false (toggle-controlled).
 */
export async function upsertUserOnSignIn(profile: UserProfile): Promise<void> {
  const ref = adminDb.collection(USERS_COLLECTION).doc(profile.uid);
  const snap = await ref.get();

  const now = FieldValue.serverTimestamp();
  const isProfessor = await checkIsProfessor(profile.email);

  if (!snap.exists) {
    await ref.set({
      uid: profile.uid,
      email: profile.email,
      displayName: profile.displayName,
      photoURL: profile.photoURL,
      isProfessor,
      createdAt: now,
      lastLoginAt: now,
    });
    return;
  }

  await ref.update({
    email: profile.email,
    displayName: profile.displayName,
    photoURL: profile.photoURL,
    isProfessor,
    lastLoginAt: now,
  });
}
