// app/dashboard/reviews/page.tsx
"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import {
    collection, doc, getDoc, query, where, orderBy, getDocs,
} from "firebase/firestore";
import { db } from "@/lib/firebaseClient";
import AuthGuard from "@/components/AuthGuard";

type UserReview = {
    id: string;
    professor_id: string;
    professor_name?: string;
    body: string;
    course: { code: string; name: string };
    term: { quarter: string; year: number };
    scores: {
        overall: number;
        difficulty: number;
        clarity: number;
        helpfulness: number;
        would_take_again: boolean;
    };
    tags: string[];
    grade_received: string | null;
    attendance_mandatory: boolean | null;
    textbook_required: boolean | null;
    created_at: { seconds: number } | null;
    updated_at: { seconds: number } | null;
};

type EditDraft = {
    scores: {
        overall: number;
        difficulty: number;
        clarity: number;
        helpfulness: number;
        would_take_again: boolean;
    };
    body: string;
    tags: string[];
    grade_received: string;
    attendance_mandatory: boolean | null;
    textbook_required: boolean | null;
};

export default function AllReviewsPage() {
    return (
        <AuthGuard>
            {(user) => <AllReviewsView user={user} />}
        </AuthGuard>
    );
}

function AllReviewsView({ user }: { user: User }) {
    const router = useRouter();
    const [reviews, setReviews] = useState<UserReview[]>([]);
    const [loading, setLoading] = useState(true);

    // Edit state
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editDraft, setEditDraft] = useState<EditDraft | null>(null);
    const [editSaving, setEditSaving] = useState(false);
    const [editError, setEditError] = useState<string | null>(null);

    // Delete state
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        const q = query(
            collection(db, "reviews"),
            where("author_id", "==", user.uid),
            orderBy("created_at", "desc"),
        );
        getDocs(q).then(async (snap) => {
            if (!active) return;
            const raw = snap.docs.map((d) => ({ id: d.id, ...d.data() } as UserReview));
            const profIds = [...new Set(raw.map((r) => r.professor_id))];
            const profNames: Record<string, string> = {};
            await Promise.all(
                profIds.map(async (pid) => {
                    const profDoc = await getDoc(doc(db, "professors", pid));
                    if (profDoc.exists()) profNames[pid] = profDoc.data().name as string;
                })
            );
            if (!active) return;
            setReviews(raw.map((r) => ({
                ...r,
                professor_name: profNames[r.professor_id] ?? r.professor_id.replace(/_/g, " "),
            })));
            setLoading(false);
        });
        return () => { active = false; };
    }, [user.uid]);

    function openEdit(r: UserReview) {
        setEditingId(r.id);
        setEditError(null);
        setEditDraft({
            scores: { ...r.scores },
            body: r.body,
            tags: r.tags ?? [],
            grade_received: r.grade_received ?? "",
            attendance_mandatory: r.attendance_mandatory ?? null,
            textbook_required: r.textbook_required ?? null,
        });
    }

    function closeEdit() {
        setEditingId(null);
        setEditDraft(null);
        setEditError(null);
    }

    async function saveEdit(reviewId: string) {
        if (!editDraft) return;
        setEditSaving(true);
        setEditError(null);
        try {
            const token = await user.getIdToken();
            const res = await fetch("/api/reviews", {
                method: "PATCH",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    review_id: reviewId,
                    scores: editDraft.scores,
                    body: editDraft.body,
                    tags: editDraft.tags,
                    grade_received: editDraft.grade_received || null,
                    attendance_mandatory: editDraft.attendance_mandatory,
                    textbook_required: editDraft.textbook_required,
                }),
            });
            const json = await res.json();
            if (!res.ok) {
                setEditError(json.error ?? "Failed to update review.");
                return;
            }
            setReviews((prev) =>
                prev.map((r) =>
                    r.id === reviewId
                        ? {
                            ...r,
                            scores: editDraft.scores,
                            body: editDraft.body,
                            tags: editDraft.tags,
                            grade_received: editDraft.grade_received || null,
                            attendance_mandatory: editDraft.attendance_mandatory,
                            textbook_required: editDraft.textbook_required,
                        }
                        : r
                )
            );
            closeEdit();
        } catch {
            setEditError("Network error. Please try again.");
        } finally {
            setEditSaving(false);
        }
    }

    async function confirmDelete(reviewId: string) {
        setDeletingId(reviewId);
        setDeleteError(null);
        try {
            const token = await user.getIdToken();
            const res = await fetch("/api/reviews", {
                method: "DELETE",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({ review_id: reviewId }),
            });
            const json = await res.json();
            if (!res.ok) {
                setDeleteError(json.error ?? "Failed to delete review.");
                return;
            }
            setReviews((prev) => prev.filter((r) => r.id !== reviewId));
            setDeleteConfirmId(null);
        } catch {
            setDeleteError("Network error. Please try again.");
        } finally {
            setDeletingId(null);
        }
    }

    const formatPosted = (seconds: number) =>
        new Date(seconds * 1000).toLocaleDateString("en-US", {
            month: "short", day: "numeric", year: "numeric",
        });

    return (
        <section className="space-y-6">
            {/* Header */}
            <div className="flex items-center gap-3">
                <button
                    type="button"
                    onClick={() => router.back()}
                    className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition text-lg leading-none"
                    aria-label="Go back"
                >
                    ←
                </button>
                <h1 className="text-xl font-medium text-gray-900 dark:text-gray-100">Your Reviews</h1>
                {!loading && (
                    <span className="text-sm text-gray-400 dark:text-gray-500">({reviews.length})</span>
                )}
            </div>

            {/* Delete error toast */}
            {deleteError && (
                <div className="rounded-md border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 px-4 py-3 text-sm text-red-700 dark:text-red-400">
                    {deleteError}
                </div>
            )}

            {/* List */}
            {loading ? (
                <p className="text-sm text-gray-400 dark:text-gray-500">Loading…</p>
            ) : reviews.length === 0 ? (
                <p className="text-sm text-gray-400 dark:text-gray-500">No reviews yet.</p>
            ) : (
                <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                    {reviews.map((r) => (
                        <li key={r.id} className="py-5">
                            {editingId === r.id && editDraft ? (
                                <EditForm
                                    draft={editDraft}
                                    onChange={setEditDraft}
                                    onSave={() => saveEdit(r.id)}
                                    onCancel={closeEdit}
                                    saving={editSaving}
                                    error={editError}
                                    review={r}
                                />
                            ) : (
                                <ReviewRow
                                    r={r}
                                    onNavigate={() => router.push(`/professors/${r.professor_id}`)}
                                    onEdit={() => openEdit(r)}
                                    onDeleteRequest={() => { setDeleteConfirmId(r.id); setDeleteError(null); }}
                                    deleteConfirmOpen={deleteConfirmId === r.id}
                                    deleting={deletingId === r.id}
                                    onDeleteConfirm={() => confirmDelete(r.id)}
                                    onDeleteCancel={() => setDeleteConfirmId(null)}
                                    formatPosted={formatPosted}
                                />
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

// ─── Review Row ───────────────────────────────────────────────────────────────

function ReviewRow({
    r,
    onNavigate,
    onEdit,
    onDeleteRequest,
    deleteConfirmOpen,
    deleting,
    onDeleteConfirm,
    onDeleteCancel,
    formatPosted,
}: {
    r: UserReview;
    onNavigate: () => void;
    onEdit: () => void;
    onDeleteRequest: () => void;
    deleteConfirmOpen: boolean;
    deleting: boolean;
    onDeleteConfirm: () => void;
    onDeleteCancel: () => void;
    formatPosted: (s: number) => string;
}) {
    const [menuOpen, setMenuOpen] = useState(false);

    return (
        <div>
            {/* Top row */}
            <div className="flex items-start justify-between gap-4">
                <div
                    className="min-w-0 flex-1 cursor-pointer group"
                    onClick={onNavigate}
                >
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100 group-hover:text-husky-purple dark:group-hover:text-husky-purpleLight transition">
                        {r.professor_name}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-400 dark:text-gray-500">
                        {r.course.code}
                        {r.course.name ? ` — ${r.course.name}` : ""}
                        {" · "}{r.term.quarter} {r.term.year}
                    </p>
                </div>

                {/* Gear menu */}
                <div className="relative flex-shrink-0">
                    <button
                        type="button"
                        onClick={() => setMenuOpen((v) => !v)}
                        className="text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 transition-colors text-sm leading-none px-1"
                        aria-label="Review options"
                    >
                        ⚙️
                    </button>
                    {menuOpen && (
                        <>
                            <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                            <div className="absolute right-0 top-full mt-1 z-20 w-28 rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-md overflow-hidden">
                                <button
                                    type="button"
                                    onClick={() => { setMenuOpen(false); onEdit(); }}
                                    className="w-full px-3 py-2 text-left text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                                >
                                    ✏️ Edit
                                </button>
                                <button
                                    type="button"
                                    onClick={() => { setMenuOpen(false); onDeleteRequest(); }}
                                    className="w-full px-3 py-2 text-left text-xs text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                                >
                                    🗑️ Delete
                                </button>
                            </div>
                        </>
                    )}
                </div>
            </div>

            {/* Scores row */}
            <div className="mt-2 flex flex-wrap items-center gap-3">
                <Stars rating={r.scores.overall} />
                <ScorePill label="Difficulty" value={r.scores.difficulty} />
                <ScorePill label="Clarity" value={r.scores.clarity} />
                <ScorePill label="Helpfulness" value={r.scores.helpfulness} />
                <span className={`text-xs px-2 py-0.5 rounded-full border ${r.scores.would_take_again
                    ? "border-green-200 dark:border-green-800 text-green-700 dark:text-green-400 bg-green-50 dark:bg-green-900/20"
                    : "border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400"}`}>
                    {r.scores.would_take_again ? "Would take again" : "Wouldn't take again"}
                </span>
            </div>

            {/* Body */}
            {r.body && (
                <p className="mt-3 text-sm text-gray-700 dark:text-gray-300 leading-relaxed">{r.body}</p>
            )}

            {/* Meta row */}
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-gray-400 dark:text-gray-500">
                {r.created_at && <span>Posted {formatPosted(r.created_at.seconds)}</span>}
                {r.updated_at && <span>· Edited {formatPosted(r.updated_at.seconds)}</span>}
                {r.grade_received && <span>· Grade: {r.grade_received}</span>}
                {r.attendance_mandatory !== null && (
                    <span>· Attendance: {r.attendance_mandatory ? "Mandatory" : "Not mandatory"}</span>
                )}
                {r.textbook_required !== null && (
                    <span>· Textbook: {r.textbook_required ? "Required" : "Not required"}</span>
                )}
            </div>

            {/* Tags */}
            {r.tags?.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                    {r.tags.map((tag) => (
                        <span
                            key={tag}
                            className="rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-0.5 text-xs text-gray-600 dark:text-gray-400"
                        >
                            {tag}
                        </span>
                    ))}
                </div>
            )}

            {/* Delete confirm strip */}
            {deleteConfirmOpen && (
                <div className="mt-3 flex items-center gap-3 rounded-md border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 px-4 py-3">
                    <p className="flex-1 text-sm text-red-700 dark:text-red-400">
                        Delete this review? This cannot be undone.
                    </p>
                    <button
                        type="button"
                        onClick={onDeleteConfirm}
                        disabled={deleting}
                        className="rounded-md bg-red-600 px-3 py-1 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50 transition"
                    >
                        {deleting ? "Deleting…" : "Yes, delete"}
                    </button>
                    <button
                        type="button"
                        onClick={onDeleteCancel}
                        className="text-xs text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition"
                    >
                        Cancel
                    </button>
                </div>
            )}
        </div>
    );
}

// ─── Edit Form ────────────────────────────────────────────────────────────────

const GRADES = ["A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D", "F", "CR", "NC", "W", "N/A"];

function EditForm({
    draft,
    onChange,
    onSave,
    onCancel,
    saving,
    error,
    review,
}: {
    draft: EditDraft;
    onChange: (d: EditDraft) => void;
    onSave: () => void;
    onCancel: () => void;
    saving: boolean;
    error: string | null;
    review: UserReview;
}) {
    function setScore(key: keyof EditDraft["scores"], value: number | boolean) {
        onChange({ ...draft, scores: { ...draft.scores, [key]: value } });
    }

    function handleTagInput(e: React.KeyboardEvent<HTMLInputElement>) {
        const input = e.currentTarget;
        if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            const tag = input.value.trim().toLowerCase();
            if (tag && !draft.tags.includes(tag)) {
                onChange({ ...draft, tags: [...draft.tags, tag] });
            }
            input.value = "";
        }
    }

    function removeTag(tag: string) {
        onChange({ ...draft, tags: draft.tags.filter((t) => t !== tag) });
    }

    return (
        <div className="rounded-lg border border-husky-purple/30 dark:border-husky-purple/20 bg-white dark:bg-gray-900 p-5 space-y-5">
            {/* Locked fields */}
            <div className="flex flex-wrap gap-2 text-xs text-gray-500 dark:text-gray-400">
                <span className="rounded bg-gray-100 dark:bg-gray-800 px-2 py-1">
                    📍 {review.course.code}{review.course.name ? ` — ${review.course.name}` : ""}
                </span>
                <span className="rounded bg-gray-100 dark:bg-gray-800 px-2 py-1">
                    🗓 {review.term.quarter} {review.term.year}
                </span>
                <span className="text-xs text-gray-400 dark:text-gray-500 self-center">
                    Course and term are locked.
                </span>
            </div>

            {/* Scores */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {(["overall", "difficulty", "clarity", "helpfulness"] as const).map((key) => (
                    <div key={key}>
                        <label className="mb-1 block text-xs font-medium capitalize text-gray-600 dark:text-gray-400">
                            {key}
                        </label>
                        <div className="flex gap-1">
                            {[1, 2, 3, 4, 5].map((n) => (
                                <button
                                    key={n}
                                    type="button"
                                    onClick={() => setScore(key, n)}
                                    className={`text-lg leading-none transition ${n <= draft.scores[key] ? "text-amber-400" : "text-gray-200 dark:text-gray-700 hover:text-amber-300"
                                        }`}
                                >
                                    ★
                                </button>
                            ))}
                        </div>
                    </div>
                ))}
            </div>

            {/* Would take again */}
            <div className="flex items-center gap-3">
                <span className="text-xs font-medium text-gray-600 dark:text-gray-400">Would take again?</span>
                <button
                    type="button"
                    onClick={() => setScore("would_take_again", true)}
                    className={`rounded-full px-3 py-1 text-xs border transition ${draft.scores.would_take_again
                        ? "bg-green-50 dark:bg-green-900/20 border-green-300 dark:border-green-700 text-green-700 dark:text-green-400"
                        : "border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-green-300"
                        }`}
                >
                    Yes
                </button>
                <button
                    type="button"
                    onClick={() => setScore("would_take_again", false)}
                    className={`rounded-full px-3 py-1 text-xs border transition ${!draft.scores.would_take_again
                        ? "bg-red-50 dark:bg-red-900/20 border-red-300 dark:border-red-700 text-red-700 dark:text-red-400"
                        : "border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-red-300"
                        }`}
                >
                    No
                </button>
            </div>

            {/* Review body */}
            <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Review</label>
                <textarea
                    rows={5}
                    value={draft.body}
                    onChange={(e) => onChange({ ...draft, body: e.target.value })}
                    className="w-full rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 placeholder:text-gray-400 focus:border-husky-purple focus:outline-none focus:ring-1 focus:ring-husky-purple resize-none"
                    placeholder="Share your experience with this professor…"
                />
            </div>

            {/* Optional fields */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Grade received</label>
                    <select
                        value={draft.grade_received}
                        onChange={(e) => onChange({ ...draft, grade_received: e.target.value })}
                        className="w-full rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 focus:border-husky-purple focus:outline-none focus:ring-1 focus:ring-husky-purple"
                    >
                        <option value="">Prefer not to say</option>
                        {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
                    </select>
                </div>
                <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Attendance mandatory?</label>
                    <select
                        value={draft.attendance_mandatory === null ? "" : String(draft.attendance_mandatory)}
                        onChange={(e) =>
                            onChange({ ...draft, attendance_mandatory: e.target.value === "" ? null : e.target.value === "true" })
                        }
                        className="w-full rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 focus:border-husky-purple focus:outline-none focus:ring-1 focus:ring-husky-purple"
                    >
                        <option value="">Unknown</option>
                        <option value="true">Yes</option>
                        <option value="false">No</option>
                    </select>
                </div>
                <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Textbook required?</label>
                    <select
                        value={draft.textbook_required === null ? "" : String(draft.textbook_required)}
                        onChange={(e) =>
                            onChange({ ...draft, textbook_required: e.target.value === "" ? null : e.target.value === "true" })
                        }
                        className="w-full rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 focus:border-husky-purple focus:outline-none focus:ring-1 focus:ring-husky-purple"
                    >
                        <option value="">Unknown</option>
                        <option value="true">Yes</option>
                        <option value="false">No</option>
                    </select>
                </div>
            </div>

            {/* Tags */}
            <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                    Tags <span className="font-normal text-gray-400">(press Enter or comma to add)</span>
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                    {draft.tags.map((tag) => (
                        <span
                            key={tag}
                            className="flex items-center gap-1 rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-0.5 text-xs text-gray-600 dark:text-gray-400"
                        >
                            {tag}
                            <button
                                type="button"
                                onClick={() => removeTag(tag)}
                                className="text-gray-400 hover:text-red-500 transition leading-none"
                            >
                                ×
                            </button>
                        </span>
                    ))}
                </div>
                <input
                    type="text"
                    onKeyDown={handleTagInput}
                    placeholder="e.g. engaging, tough-grader"
                    className="w-full rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 placeholder:text-gray-400 focus:border-husky-purple focus:outline-none focus:ring-1 focus:ring-husky-purple"
                />
            </div>

            {/* Error */}
            {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-1">
                <button
                    type="button"
                    onClick={onCancel}
                    disabled={saving}
                    className="rounded-md px-4 py-2 text-sm font-medium text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-gray-700 hover:border-gray-400 transition disabled:opacity-50"
                >
                    Cancel
                </button>
                <button
                    type="button"
                    onClick={onSave}
                    disabled={saving || !draft.body.trim()}
                    className="rounded-md bg-husky-purple px-4 py-2 text-sm font-medium text-white hover:bg-husky-purple/90 disabled:opacity-50 transition"
                >
                    {saving ? "Saving…" : "Save changes"}
                </button>
            </div>
        </div>
    );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function Stars({ rating }: { rating: number }) {
    return (
        <span className="text-xs tracking-wide">
            {[1, 2, 3, 4, 5].map((i) => (
                <span key={i} className={i <= rating ? "text-amber-400" : "text-gray-200 dark:text-gray-700"}>★</span>
            ))}
        </span>
    );
}

function ScorePill({ label, value }: { label: string; value: number }) {
    return (
        <span className="text-xs text-gray-500 dark:text-gray-400">
            {label}: <span className="font-medium text-gray-700 dark:text-gray-300">{value}/5</span>
        </span>
    );
}