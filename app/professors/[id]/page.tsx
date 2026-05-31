// app/professors/[id]/page.tsx
"use client";

import { useEffect, useState, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  doc, getDoc, collection, query, where, getDocs,
} from "firebase/firestore";
import { db } from "@/lib/firebaseClient";
import AuthGuard from "@/components/AuthGuard";
import type { User } from "firebase/auth";
import { canUserWriteReviews } from "@/lib/reviewEligibility";

// ─── Types ────────────────────────────────────────────────────────────────────

type IAsystemEntry = {
  course_code: string;
  section: string;
  quarter: string;
  year: number;
  responses: number;
  enrollment: number;
  overall_summative: number;
  cei: number;
  summative_items: {
    course_as_whole: number;
    course_content: number;
    instructor_contribution: number;
    instructor_effectiveness: number;
  };
  ai_summary: string | null;
};

type Professor = {
  id: string;
  name: string;
  department: string;
  campus: string[];
  email: string;
  bio: string;
  courses_taught: string[];
  iasystem_ratings: IAsystemEntry[];
  ias_review_id?: string;
  overall_rating: number;
  ratings_count: number;
  tags: string[];
  summary: string | null;
  summary_updated_at: { seconds: number } | null;
  summary_review_count: number;
};

type Review = {
  id: string;
  professor_id: string;
  author_id: string;
  course: { code: string; name: string };
  campus: string;
  term: { quarter: string; year: number };
  scores: {
    overall: number;
    difficulty: number;
    clarity: number;
    helpfulness: number;
    would_take_again: boolean;
  };
  body: string;
  tags: string[];
  verified: boolean;
  created_at: { seconds: number } | null;
  updated_at: { seconds: number } | null;
  votes: { helpful: number; not_helpful: number };
};

// Firestore docs include dynamic voter_helpful_{uid} / voter_not_helpful_{uid} fields.
// Cast through this alias when reading or writing those keys.
type ReviewRecord = Review & Record<string, unknown>;

const SUMMATIVE_LABELS: Record<keyof IAsystemEntry["summative_items"], string> = {
  course_as_whole: "Course as a whole",
  course_content: "Course content",
  instructor_contribution: "Instructor contribution",
  instructor_effectiveness: "Instructor effectiveness",
};

type ReviewAccessState = "checking" | "allowed" | "blocked";

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ProfessorPage() {
  return <AuthGuard>{(user) => <ProfessorView user={user} />}</AuthGuard>;
}

function ProfessorView({ user }: { user: User }) {
  const params = useParams();
  const router = useRouter();
  const professorId = params.id as string;

  const [professor, setProfessor] = useState<Professor | null>(null);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [reviewAccess, setReviewAccess] = useState<ReviewAccessState>("checking");

  const [starFilter, setStarFilter] = useState<number | null>(null);
  const [courseFilter, setCourseFilter] = useState<string>("All");
  const [campusFilter, setCampusFilter] = useState<string>("All");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sortOrder, setSortOrder] = useState<"posted" | "term">("posted");

  useEffect(() => {
    async function load() {
      try {
        const profSnap = await getDoc(doc(db, "professors", professorId));
        if (!profSnap.exists()) { setNotFound(true); return; }
        const profData = { id: profSnap.id, ...profSnap.data() } as Professor;
        setProfessor(profData);

        const reviewsQ = query(
          collection(db, "reviews"),
          where("professor_id", "==", professorId)
        );
        const reviewsSnap = await getDocs(reviewsQ);
        const fetched = reviewsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as ReviewRecord));
        fetched.sort((a, b) => (b.created_at?.seconds ?? 0) - (a.created_at?.seconds ?? 0));
        setReviews(fetched);
      } catch (err) {
        console.error("Failed to load professor:", err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [professorId]);

  useEffect(() => {
    let active = true;
    canUserWriteReviews(user.email)
      .then((canWrite) => { if (!active) return; setReviewAccess(canWrite ? "allowed" : "blocked"); })
      .catch(() => { if (!active) return; setReviewAccess("allowed"); });
    return () => { active = false; };
  }, [user.email]);

  function handleVoteUpdate(reviewId: string, newVotes: { helpful: number; not_helpful: number }, userVote: string | null) {
    setReviews((prev) =>
      prev.map((r) => {
        if (r.id !== reviewId) return r;
        const updated: ReviewRecord = { ...r, votes: newVotes };
        delete updated[`voter_helpful_${user.uid}`];
        delete updated[`voter_not_helpful_${user.uid}`];
        if (userVote === "helpful") updated[`voter_helpful_${user.uid}`] = true;
        if (userVote === "not_helpful") updated[`voter_not_helpful_${user.uid}`] = true;
        return updated;
      })
    );
  }

  function handleReviewDeleted(reviewId: string) {
    setReviews((prev) => prev.filter((r) => r.id !== reviewId));
  }

  const reviewCampuses = useMemo(() => {
    const s = new Set(reviews.map((r) => r.campus));
    return Array.from(s).sort();
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    const QUARTER_ORDER: Record<string, number> = { Autumn: 4, Summer: 3, Spring: 2, Winter: 1 };
    const filtered = reviews.filter((r) => {
      const starOk = starFilter === null || r.scores.overall === starFilter;
      const courseOk = courseFilter === "All" || r.course.code === courseFilter;
      const campusOk = campusFilter === "All" || r.campus === campusFilter;
      const verifiedOk = !verifiedOnly || r.verified;
      return starOk && courseOk && campusOk && verifiedOk;
    });
    if (sortOrder === "term") {
      filtered.sort((a, b) => {
        const yearDiff = b.term.year - a.term.year;
        if (yearDiff !== 0) return yearDiff;
        return (QUARTER_ORDER[b.term.quarter] ?? 0) - (QUARTER_ORDER[a.term.quarter] ?? 0);
      });
    } else {
      filtered.sort((a, b) => (b.created_at?.seconds ?? 0) - (a.created_at?.seconds ?? 0));
    }
    return filtered;
  }, [reviews, starFilter, courseFilter, campusFilter, verifiedOnly, sortOrder]);

  const buzzWords = useMemo(() => {
    const freq: Record<string, number> = {};
    for (const r of reviews) {
      for (const tag of r.tags ?? []) freq[tag] = (freq[tag] ?? 0) + 1;
    }
    return Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 10);
  }, [reviews]);

  const hasEnoughForSummary = reviews.filter((r) => r.verified).length >= 5;

  if (loading) return <div className="flex justify-center py-24"><Spinner /></div>;

  if (notFound || !professor) {
    return (
      <div className="flex flex-col items-center gap-4 py-24 text-center">
        <p className="text-lg font-semibold text-gray-700 dark:text-gray-300">Professor not found.</p>
        <Link href="/search" className="text-sm text-husky-purple dark:text-husky-purpleLight hover:underline">← Back to search</Link>
      </div>
    );
  }

  const hasReviews = reviews.length > 0;
  const canWriteReview = reviewAccess === "allowed";
  const verifiedCount = reviews.filter((r) => r.verified).length;
  const unverifiedCount = reviews.filter((r) => !r.verified).length;
  const verifiedAvg = verifiedCount > 0
    ? Math.round((reviews.filter((r) => r.verified).reduce((s, r) => s + r.scores.overall, 0) / verifiedCount) * 10) / 10
    : 0;
  const unverifiedAvg = unverifiedCount > 0
    ? Math.round((reviews.filter((r) => !r.verified).reduce((s, r) => s + r.scores.overall, 0) / unverifiedCount) * 10) / 10
    : 0;

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
        <Link href="/dashboard" className="hover:text-husky-purple dark:hover:text-husky-purpleLight transition-colors">Dashboard</Link>
        <span className="text-gray-300 dark:text-gray-600">/</span>
        <Link href="/search" className="hover:text-husky-purple dark:hover:text-husky-purpleLight transition-colors">Browse Professors</Link>
        <span className="text-gray-300 dark:text-gray-600">/</span>
        <span className="text-gray-700 dark:text-gray-300 font-medium">{professor.name}</span>
      </nav>

      {/* ── Hero ────────────────────────────────────────────────────────────── */}
      <div className="rounded-lg bg-white dark:bg-gray-800 p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-husky-light dark:bg-husky-purple/20 text-husky-purple dark:text-husky-purpleLight text-2xl font-bold">
              {professor.name[0]}
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">{professor.name}</h1>
              <p className="text-sm text-gray-500 dark:text-gray-400">{professor.department}</p>
              <p className="text-xs text-husky-metallic dark:text-husky-gold mt-0.5">{professor.campus.join(" / ")}</p>
            </div>
          </div>

          <button
            type="button"
            disabled={!canWriteReview}
            onClick={() => router.push(`/professors/${professor.id}/review`)}
            className={`rounded-md px-4 py-2 text-sm font-medium transition-colors ${canWriteReview
              ? "bg-husky-purple text-white hover:bg-husky-purple/90"
              : "cursor-not-allowed bg-gray-300 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
              }`}
          >
            {canWriteReview ? "✏️ Write a Review" : "✏️ Review Disabled"}
          </button>
        </div>

        {!canWriteReview && (
          <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">Professor accounts cannot submit reviews.</p>
        )}

        {professor.bio && (
          <p className="mt-4 text-sm text-gray-600 dark:text-gray-300 leading-relaxed">{professor.bio}</p>
        )}

        <div className="mt-5 grid grid-cols-3 gap-3">
          <div className="flex flex-col items-center py-5 px-4 gap-1 rounded-2xl bg-husky-light dark:bg-husky-purple/20">
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">Overall</span>
            <span className="text-3xl font-bold text-husky-purple dark:text-husky-purpleLight">
              {professor.overall_rating > 0 ? professor.overall_rating.toFixed(1) : "—"}
            </span>
            <StarRow rating={professor.overall_rating} size="sm" />
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {professor.ratings_count} review{professor.ratings_count !== 1 ? "s" : ""}
            </span>
          </div>

          <div className="flex flex-col items-center py-5 px-4 gap-1 rounded-2xl bg-green-50 dark:bg-green-900/20 border border-green-100 dark:border-green-800">
            <span className="text-xs font-semibold uppercase tracking-wide text-green-600 dark:text-green-400">✓ Verified</span>
            <span className="text-3xl font-bold text-husky-purple dark:text-husky-purpleLight">
              {verifiedAvg > 0 ? verifiedAvg.toFixed(1) : "—"}
            </span>
            <StarRow rating={verifiedAvg} size="sm" />
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {verifiedCount} review{verifiedCount !== 1 ? "s" : ""}
            </span>
          </div>

          <div className="flex flex-col items-center py-5 px-4 gap-1 rounded-2xl bg-gray-50 dark:bg-gray-900 border border-gray-100 dark:border-gray-700">
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">Unverified</span>
            <span className="text-3xl font-bold text-husky-purple dark:text-husky-purpleLight">
              {unverifiedAvg > 0 ? unverifiedAvg.toFixed(1) : "—"}
            </span>
            <StarRow rating={unverifiedAvg} size="sm" />
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {unverifiedCount} review{unverifiedCount !== 1 ? "s" : ""}
            </span>
          </div>
        </div>

        <div className="mt-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500 mb-2">Courses Taught</p>
          <div className="flex flex-wrap gap-2">
            {professor.courses_taught.map((c) => (
              <span key={c} className="rounded-full border border-gray-200 dark:border-gray-700 px-3 py-1 text-xs font-medium text-gray-700 dark:text-gray-300">{c}</span>
            ))}
          </div>
        </div>
      </div>

      {/* ── IASystem Ratings ─────────────────────────────────────────────────── */}
      {professor.ias_review_id && (
        <Link
          href={`/professors/${professor.id}/ias`}
          className="group flex items-center justify-between gap-4 rounded-lg bg-white dark:bg-gray-800 p-6 shadow-sm transition-colors hover:bg-husky-light/40 dark:hover:bg-husky-purple/10"
        >
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-husky-light dark:bg-husky-purple/20 text-2xl">
              🏛️
            </div>
            <div>
              <h2 className="font-semibold text-gray-900 dark:text-gray-100">IASystem Ratings</h2>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                View numerical ordinal ratings from official UW course evaluations.
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-md bg-husky-purple px-4 py-2 text-sm font-medium text-white transition-colors group-hover:bg-husky-purple/90">
            View IAS Reviews →
          </span>
        </Link>
      )}

      {/* ── AI Summary ────────────────────────────────────────────────────────── */}
      <AISummarySection
        professor={professor}
        reviewCount={reviews.length}
        verifiedCount={verifiedCount}
        hasEnough={hasEnoughForSummary}
        user={user}
      />

      {/* ── Buzz-words ───────────────────────────────────────────────────────── */}
      {buzzWords.length > 0 && (
        <div className="rounded-lg bg-white dark:bg-gray-800 p-6 shadow-sm">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500 mb-3">What Students Say</h2>
          <div className="flex flex-wrap gap-2">
            {buzzWords.map(([tag, count]) => (
              <BuzzWord key={tag} tag={tag} count={count} total={reviews.length} />
            ))}
          </div>
        </div>
      )}

      {/* ── Reviews ──────────────────────────────────────────────────────────── */}
      <div className="rounded-lg bg-white dark:bg-gray-800 p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold text-gray-900 dark:text-gray-100">
            Student Reviews
            {hasReviews && <span className="ml-2 text-sm font-normal text-gray-400 dark:text-gray-500">({reviews.length})</span>}
          </h2>

          {hasReviews && (
            <div className="flex flex-wrap gap-3">
              {/* Star filter */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-gray-500 dark:text-gray-400">Stars:</span>
                <button type="button" onClick={() => setStarFilter(null)}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${starFilter === null ? "bg-husky-purple text-white" : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600"}`}>
                  All
                </button>
                {[5, 4, 3, 2, 1].map((s) => (
                  <button key={s} type="button" onClick={() => setStarFilter(starFilter === s ? null : s)}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${starFilter === s ? "bg-husky-purple text-white" : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600"}`}>
                    {s}★
                  </button>
                ))}
              </div>

              {/* Course filter */}
              <select
                value={courseFilter}
                onChange={(e) => setCourseFilter(e.target.value)}
                className="rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2 py-1 text-xs text-gray-600 dark:text-gray-300 focus:outline-none focus:ring-1 focus:ring-husky-purple"
              >
                <option value="All">All courses</option>
                {Array.from(new Set(reviews.map((r) => r.course.code))).sort().map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>

              {/* Campus filter */}
              {reviewCampuses.length > 1 && (
                <select
                  value={campusFilter}
                  onChange={(e) => setCampusFilter(e.target.value)}
                  className="rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2 py-1 text-xs text-gray-600 dark:text-gray-300 focus:outline-none focus:ring-1 focus:ring-husky-purple"
                >
                  <option value="All">All campuses</option>
                  {reviewCampuses.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              )}

              {/* Verified toggle */}
              <button type="button" onClick={() => setVerifiedOnly((v) => !v)}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${verifiedOnly ? "bg-green-600 text-white" : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600"}`}>
                ✓ Verified only
              </button>

              {/* Sort */}
              <div className="flex items-center rounded-full border border-gray-200 dark:border-gray-700 overflow-hidden text-xs">
                <button type="button" onClick={() => setSortOrder("posted")}
                  className={`px-3 py-1 transition-colors ${sortOrder === "posted" ? "bg-husky-purple text-white" : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"}`}>
                  Most Recent Post
                </button>
                <button type="button" onClick={() => setSortOrder("term")}
                  className={`px-3 py-1 transition-colors ${sortOrder === "term" ? "bg-husky-purple text-white" : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"}`}>
                  Most Recent Term
                </button>
              </div>
            </div>
          )}
        </div>

        {!hasReviews ? (
          <NoReviewsState professorId={professor.id} canWriteReview={canWriteReview} />
        ) : filteredReviews.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">No reviews match the current filters.</p>
        ) : (
          <div className="space-y-3">
            {filteredReviews.map((r) => (
              <ReviewCard
                key={r.id}
                review={r}
                currentUser={user}
                onVoteUpdate={handleVoteUpdate}
                onDeleted={handleReviewDeleted}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── IAsystem Panel ───────────────────────────────────────────────────────────

function IAsystemPanel({ entries }: { entries: IAsystemEntry[] }) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  if (!entries || entries.length === 0) return null;
  const selected = entries[selectedIdx];

  return (
    <div className="rounded-lg bg-white dark:bg-gray-800 p-6 shadow-sm">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500 mb-4">IASystem Ratings</h2>

      <div className="mb-4 flex flex-wrap gap-2">
        {entries.map((e, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setSelectedIdx(i)}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${selectedIdx === i
              ? "border-husky-purple bg-husky-purple text-white"
              : "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:border-husky-purple hover:text-husky-purple dark:hover:text-husky-purpleLight"
              }`}
          >
            {e.course_code} · {e.quarter} {e.year} {e.section && `· §${e.section}`}
          </button>
        ))}
      </div>

      {selected && (
        <>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div className="space-y-3">
              {(Object.keys(SUMMATIVE_LABELS) as (keyof IAsystemEntry["summative_items"])[]).map((key) => {
                const val = selected.summative_items[key];
                const pct = (val / 5) * 100;
                return (
                  <div key={key} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-gray-600 dark:text-gray-400">{SUMMATIVE_LABELS[key]}</span>
                      <span className="text-xs font-medium text-gray-700 dark:text-gray-300 w-8 text-right">
                        {val > 0 ? val.toFixed(1) : "—"}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-gray-100 dark:bg-gray-700">
                      <div
                        className="h-1.5 rounded-full bg-husky-purple dark:bg-husky-purpleLight transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col items-center justify-center rounded-xl bg-husky-light dark:bg-husky-purple/20 py-3 px-4 gap-0.5">
                  <div className="flex items-center gap-1">
                    <span className="text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">Overall</span>
                    <Tooltip text="Average of the four summative items. Reported on a 0–5 scale." />
                  </div>
                  <span className="text-2xl font-bold text-husky-purple dark:text-husky-purpleLight">
                    {selected.overall_summative > 0 ? selected.overall_summative.toFixed(1) : "—"}
                  </span>
                  <span className="text-xs text-gray-400 dark:text-gray-500">out of 5.0</span>
                </div>

                <div className="flex flex-col items-center justify-center rounded-xl bg-husky-light dark:bg-husky-purple/20 py-3 px-4 gap-0.5">
                  <div className="flex items-center gap-1">
                    <span className="text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">CEI</span>
                    <Tooltip text="Course Evaluation Index — a composite score weighted across all evaluation items. Reported on a 1–7 scale." />
                  </div>
                  <span className="text-2xl font-bold text-husky-purple dark:text-husky-purpleLight">
                    {selected.cei > 0 ? selected.cei.toFixed(1) : "—"}
                  </span>
                  <span className="text-xs text-gray-400 dark:text-gray-500">out of 7.0</span>
                </div>
              </div>

              <p className="text-xs text-gray-400 dark:text-gray-500 text-center">
                {selected.responses} / {selected.enrollment} responses
              </p>
            </div>
          </div>

          {selected.ai_summary && (
            <div className="mt-4 rounded-md border border-husky-light dark:border-husky-purple/30 bg-husky-light/40 dark:bg-husky-purple/10 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500 mb-1">Student Comments Summary</p>
              <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed">{selected.ai_summary}</p>
            </div>
          )}
        </>
      )}

      <p className="mt-3 text-xs text-gray-400 dark:text-gray-500">Source: UW IASystem official evaluation data.</p>
    </div>
  );
}

// ─── Tooltip ──────────────────────────────────────────────────────────────────

function Tooltip({ text }: { text: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative inline-flex items-center">
      <button
        type="button"
        onMouseEnter={() => setVisible(true)}
        onMouseLeave={() => setVisible(false)}
        onFocus={() => setVisible(true)}
        onBlur={() => setVisible(false)}
        className="flex h-4 w-4 items-center justify-center rounded-full border border-gray-300 dark:border-gray-600 text-gray-400 dark:text-gray-500 text-xs hover:border-husky-purple hover:text-husky-purple dark:hover:text-husky-purpleLight focus:outline-none"
        aria-label="More information"
      >
        i
      </button>
      {visible && (
        <div className="absolute left-1/2 bottom-full mb-1.5 -translate-x-1/2 z-10 w-56 rounded-md border border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-xs text-gray-600 dark:text-gray-300 shadow-md">
          {text}
        </div>
      )}
    </div>
  );
}

// ─── AI Summary ───────────────────────────────────────────────────────────────

const STALE_THRESHOLD = 3;

function AISummarySection({
  professor, reviewCount, verifiedCount, hasEnough, user,
}: {
  professor: Professor;
  reviewCount: number;
  verifiedCount: number;
  hasEnough: boolean;
  user: User;
}) {
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<string | null>(professor.summary);
  const [summaryReviewCount, setSummaryReviewCount] = useState<number>(professor.summary_review_count ?? 0);
  const [updatedAt, setUpdatedAt] = useState<{ seconds: number } | null>(professor.summary_updated_at);
  const [error, setError] = useState<string | null>(null);

  const isStale = !!summary && verifiedCount - summaryReviewCount >= STALE_THRESHOLD;

  async function fetchSummary() {
    setLoading(true);
    setError(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/summary/${professor.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      let data: Record<string, unknown> = {};
      try { data = await res.json(); } catch { throw new Error(`Server error (${res.status})`); }
      if (!res.ok) throw new Error((data.error as string) ?? `Server error (${res.status})`);
      setSummary(data.summary as string);
      setSummaryReviewCount(data.review_count as number);
      setUpdatedAt({ seconds: Math.floor(Date.now() / 1000) });
    } catch (err) {
      setError("Couldn't load summary. Try again later.");
      console.error("[AISummarySection]", err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-lg bg-white dark:bg-gray-800 p-6 shadow-sm">
      <div className="flex items-center gap-2 mb-3">
        <SparkleIcon className="h-4 w-4 text-husky-purple dark:text-husky-purpleLight" />
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">AI-Generated Summary</h2>
        <span className="rounded-full bg-husky-light dark:bg-husky-purple/20 px-2 py-0.5 text-xs font-medium text-husky-metallic dark:text-husky-gold">Powered by Gemini</span>
      </div>

      {!hasEnough ? (
        <div className="rounded-md bg-gray-50 dark:bg-gray-900 border border-dashed border-gray-200 dark:border-gray-700 px-4 py-5 text-center">
          <p className="text-sm text-gray-500 dark:text-gray-400">
            AI summaries require <span className="font-semibold">5 verified reviews</span>.
          </p>
          <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
            {verifiedCount === 0
              ? "No verified reviews yet."
              : `${5 - verifiedCount} more verified review${5 - verifiedCount !== 1 ? "s" : ""} needed.`}
          </p>
          {reviewCount > verifiedCount && (
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
              {reviewCount - verifiedCount} unverified review{reviewCount - verifiedCount !== 1 ? "s" : ""} not counted toward this threshold.
            </p>
          )}
        </div>
      ) : summary ? (
        <div className="space-y-3">
          <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed">{summary}</p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {updatedAt && (
              <p className="text-xs text-gray-400 dark:text-gray-500">
                Last updated {new Date(updatedAt.seconds * 1000).toLocaleDateString()}
                {summaryReviewCount > 0 && ` · based on ${summaryReviewCount} verified review${summaryReviewCount !== 1 ? "s" : ""}`}
              </p>
            )}
            {isStale && (
              <div className="flex items-center gap-2">
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  {verifiedCount - summaryReviewCount} new review{verifiedCount - summaryReviewCount !== 1 ? "s" : ""} since last summary
                </p>
                <button
                  type="button"
                  onClick={fetchSummary}
                  disabled={loading}
                  className="flex items-center gap-1.5 rounded-md border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 px-3 py-1 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/30 disabled:opacity-60 transition-colors"
                >
                  {loading ? <><Spinner small /> Regenerating...</> : "↺ Regenerate"}
                </button>
              </div>
            )}
          </div>
          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
        </div>
      ) : (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-gray-500 dark:text-gray-400">This professor has enough verified reviews for an AI summary.</p>
          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
          <button
            type="button"
            onClick={fetchSummary}
            disabled={loading}
            className="flex items-center gap-2 rounded-md bg-husky-purple px-4 py-2 text-sm font-medium text-white hover:bg-husky-purple/90 disabled:opacity-60 transition-colors"
          >
            {loading ? <><Spinner small /> Generating...</> : "Generate Summary"}
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Review card ──────────────────────────────────────────────────────────────

function ReviewCard({
  review: r,
  currentUser,
  onVoteUpdate,
  onDeleted,
}: {
  review: ReviewRecord;
  currentUser: User;
  onVoteUpdate: (reviewId: string, votes: { helpful: number; not_helpful: number }, userVote: string | null) => void;
  onDeleted: (reviewId: string) => void;
}) {
  const router = useRouter();
  const isOwner = r.author_id === currentUser.uid;

  // Cast to record to safely read dynamic per-user vote fields
  const userVotedHelpful = r[`voter_helpful_${currentUser.uid}`] === true;
  const userVotedNotHelpful = r[`voter_not_helpful_${currentUser.uid}`] === true;

  const [voting, setVoting] = useState(false);
  const [showOwnerMenu, setShowOwnerMenu] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const postedDate = r.created_at
    ? new Date(r.created_at.seconds * 1000).toLocaleDateString("en-US", { month: "short", year: "numeric" })
    : null;

  const editedDate = r.updated_at
    ? new Date(r.updated_at.seconds * 1000).toLocaleDateString("en-US", { month: "long", year: "numeric" })
    : null;

  async function handleVote(vote: "helpful" | "not_helpful") {
    if (voting) return;
    setVoting(true);
    try {
      const token = await currentUser.getIdToken();
      const res = await fetch(`/api/reviews/${r.id}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ vote }),
      });
      if (res.ok) {
        const data = await res.json();
        onVoteUpdate(r.id, data.votes, data.userVote);
      }
    } catch (err) {
      console.error("[ReviewCard] vote failed:", err);
    } finally {
      setVoting(false);
    }
  }

  async function handleDelete() {
    if (deleteConfirmText !== "DELETE") return;
    setDeleting(true);
    setDeleteError("");
    try {
      const token = await currentUser.getIdToken();
      const res = await fetch("/api/reviews", {
        method: "DELETE",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ review_id: r.id }),
      });
      if (res.ok) {
        setShowDeleteModal(false);
        onDeleted(r.id);
      } else {
        const data = await res.json();
        setDeleteError(data.error ?? "Failed to delete review.");
      }
    } catch {
      setDeleteError("Network error. Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div className="rounded-lg border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 p-4 space-y-2">
        {/* Top row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Left: identity */}
          <div className="flex items-center gap-2">
            <StarRow rating={r.scores.overall} size="sm" />
            <span className="text-xs font-medium text-gray-700 dark:text-gray-300">{r.course.code}</span>
            <span className="text-xs text-gray-400 dark:text-gray-500">Taken {r.term.quarter} {r.term.year}</span>
            <span className="rounded-full bg-gray-100 dark:bg-gray-700 px-2 py-0.5 text-xs text-gray-500 dark:text-gray-400">{r.campus}</span>
          </div>

          {/* Right: scores/meta + owner actions */}
          <div className="flex flex-wrap items-center gap-2">
            {r.verified ? (
              <span className="flex items-center gap-1 rounded-full bg-green-50 dark:bg-green-900/20 border border-green-100 dark:border-green-800 px-2 py-0.5 text-xs font-medium text-green-700 dark:text-green-400">✓ Verified</span>
            ) : (
              <span className="flex items-center gap-1 rounded-full bg-gray-100 dark:bg-gray-700 border border-gray-200 dark:border-gray-700 px-2 py-0.5 text-xs font-medium text-gray-500 dark:text-gray-400">Unverified</span>
            )}
            <span className="text-xs text-gray-500 dark:text-gray-400">Clarity <span className="font-medium text-gray-700 dark:text-gray-300">{r.scores.clarity}</span></span>
            <span className="text-xs text-gray-500 dark:text-gray-400">Help <span className="font-medium text-gray-700 dark:text-gray-300">{r.scores.helpfulness}</span></span>
            <span className="text-xs text-gray-500 dark:text-gray-400">Diff <span className="font-medium text-gray-700 dark:text-gray-300">{r.scores.difficulty}</span></span>
            {r.scores.would_take_again
              ? <span className="text-xs text-green-600 dark:text-green-400 font-medium">Would take again ✓</span>
              : <span className="text-xs text-red-500 dark:text-red-400 font-medium">Wouldn't take again</span>}
            {postedDate && <span className="text-xs text-gray-400 dark:text-gray-500">· Posted {postedDate}</span>}

            {/* Owner actions — gear dropdown */}
            {isOwner && (
              <div className="relative ml-1">
                <button
                  type="button"
                  onClick={() => setShowOwnerMenu((v) => !v)}
                  className="text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 transition-colors text-sm leading-none px-1"
                  aria-label="Review options"
                >
                  ⚙️
                </button>
                {showOwnerMenu && (
                  <>
                    {/* Click-outside backdrop */}
                    <div className="fixed inset-0 z-10" onClick={() => setShowOwnerMenu(false)} />
                    <div className="absolute right-0 top-full mt-1 z-20 w-28 rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-md overflow-hidden">
                      <button
                        type="button"
                        onClick={() => { setShowOwnerMenu(false); router.push(`/professors/${r.professor_id}/review?edit=${r.id}`); }}
                        className="w-full px-3 py-2 text-left text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                      >
                        ✏️ Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => { setShowOwnerMenu(false); setShowDeleteModal(true); setDeleteConfirmText(""); setDeleteError(""); }}
                        className="w-full px-3 py-2 text-left text-xs text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                      >
                        🗑️ Delete
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Body */}
        <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed">{r.body}</p>

        {/* Tags */}
        {r.tags && r.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {r.tags.map((t) => (
              <span key={t} className="rounded-full bg-husky-light dark:bg-husky-purple/20 px-2 py-0.5 text-xs text-husky-metallic dark:text-husky-gold">#{t}</span>
            ))}
          </div>
        )}

        {/* Bottom row: votes (left) + last edited (right) */}
        <div className="flex items-center justify-between pt-1 gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-gray-400 dark:text-gray-500">Helpful?</span>
            <button
              type="button"
              onClick={() => handleVote("helpful")}
              disabled={voting}
              className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium transition-colors disabled:opacity-60 ${userVotedHelpful
                  ? "border-green-400 bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400"
                  : "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:border-green-400 hover:text-green-600"
                }`}
              aria-label="Mark as helpful"
            >
              👍 {r.votes?.helpful ?? 0}
            </button>
            <button
              type="button"
              onClick={() => handleVote("not_helpful")}
              disabled={voting}
              className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium transition-colors disabled:opacity-60 ${userVotedNotHelpful
                  ? "border-red-400 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400"
                  : "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:border-red-300 hover:text-red-500"
                }`}
              aria-label="Mark as not helpful"
            >
              👎 {r.votes?.not_helpful ?? 0}
            </button>
          </div>

          {editedDate && (
            <span className="text-xs text-gray-400 dark:text-gray-500 italic">(last edited {editedDate})</span>
          )}
        </div>
      </div>

      {/* ── Delete confirmation modal ── */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-xl bg-white dark:bg-gray-800 p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/30">
                <svg className="h-5 w-5 text-red-600 dark:text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                </svg>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Delete this review?</h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">This action cannot be undone.</p>
              </div>
            </div>

            <p className="text-xs text-gray-600 dark:text-gray-400">
              Type <span className="font-mono font-semibold text-red-600 dark:text-red-400">DELETE</span> to confirm.
            </p>
            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="Type DELETE to confirm"
              className="w-full rounded-md border border-gray-300 dark:border-gray-600 px-3 py-2 text-sm focus:border-red-400 focus:outline-none focus:ring-1 focus:ring-red-400"
              autoFocus
            />

            {deleteError && (
              <p className="text-xs text-red-600 dark:text-red-400">{deleteError}</p>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                disabled={deleting}
                className="flex-1 rounded-md border border-gray-300 dark:border-gray-600 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleteConfirmText !== "DELETE" || deleting}
                className="flex-1 flex items-center justify-center gap-2 rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
              >
                {deleting ? <><Spinner small /> Deleting…</> : "Delete Review"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ─── No reviews state ─────────────────────────────────────────────────────────

function NoReviewsState({ professorId, canWriteReview }: { professorId: string; canWriteReview: boolean }) {
  const router = useRouter();
  return (
    <div className="flex flex-col items-center gap-3 py-10 text-center">
      <div className="text-4xl">📝</div>
      <p className="text-sm font-medium text-gray-700 dark:text-gray-300">No peer reviews yet.</p>
      <p className="text-xs text-gray-400 dark:text-gray-500">Be the first to leave a verified review.</p>
      <button
        type="button"
        disabled={!canWriteReview}
        onClick={() => router.push(`/professors/${professorId}/review`)}
        className={`mt-1 rounded-md px-4 py-2 text-sm font-medium transition-colors ${canWriteReview
          ? "bg-husky-purple text-white hover:bg-husky-purple/90"
          : "cursor-not-allowed bg-gray-300 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
          }`}
      >
        {canWriteReview ? "Write a Review" : "Review Disabled"}
      </button>
    </div>
  );
}

// ─── Buzz-word chip ───────────────────────────────────────────────────────────

function BuzzWord({ tag, count, total }: { tag: string; count: number; total: number }) {
  const pct = Math.round((count / total) * 100);
  const weight = count / total;
  const size = weight > 0.5 ? "text-base" : weight > 0.3 ? "text-sm" : "text-xs";
  const isNegative = ["disorganized", "no-curve", "fast-paced", "test-heavy"].includes(tag);

  return (
    <div
      className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 border cursor-default ${isNegative
        ? "border-red-100 dark:border-red-800 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400"
        : "border-husky-purple/20 bg-husky-light dark:bg-husky-purple/20 text-husky-purple dark:text-husky-purpleLight"
        }`}
      title={`${count} mention${count !== 1 ? "s" : ""} (${pct}% of reviews)`}
    >
      <span className={`font-medium ${size}`}>{isNegative ? "∼" : "↗"} {tag.replace(/-/g, " ")}</span>
      <span className="text-xs opacity-60">({count})</span>
    </div>
  );
}

// ─── Star row ─────────────────────────────────────────────────────────────────

function StarRow({ rating, size }: { rating: number; size: "sm" | "md" }) {
  const s = size === "md" ? "h-4 w-4" : "h-3 w-3";
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} className={`${s} ${i <= Math.round(rating) ? "fill-yellow-400 text-yellow-400" : "fill-gray-200 dark:fill-gray-600 text-gray-200 dark:text-gray-700"}`} viewBox="0 0 24 24">
          <path d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
        </svg>
      ))}
    </div>
  );
}

// ─── Icons & utilities ────────────────────────────────────────────────────────

function SparkleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z" />
    </svg>
  );
}

function Spinner({ small }: { small?: boolean }) {
  const s = small ? "h-3.5 w-3.5" : "h-6 w-6";
  return <span aria-hidden="true" className={`inline-block ${s} animate-spin rounded-full border-2 border-white border-t-transparent`} />;
}
