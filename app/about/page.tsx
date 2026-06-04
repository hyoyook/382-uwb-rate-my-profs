// app/about/page.tsx
export default function AboutPage() {
  return (
    <article className="divide-y divide-gray-100 dark:divide-gray-700/60 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden shadow-sm">

      {/* ── Hero ──────────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-gray-800 px-8 pt-10 pb-8">
        <h1 className="text-3xl font-semibold text-gray-900 dark:text-gray-50 leading-tight">
          About Rate My Husky
        </h1>
        <p className="mt-2 text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
          A verified instructor review platform built exclusively for University
          of Washington students — by Alec Situ, Hyobin Yook, and Bennett
          Anderson for CSS 382 (Spring 2026).
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <a
            href="https://382-uwb-rate-my-profs.vercel.app/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-husky-purple/30 bg-husky-purple/10 px-3 py-1 text-xs font-medium text-husky-purple dark:text-husky-purpleLight hover:bg-husky-purple/20 transition-colors"
          >
            🌐 Live App
          </a>
          <a
            href="https://github.com/hyoyook/382-uwb-rate-my-profs"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-1 text-xs font-medium text-gray-600 dark:text-gray-300 hover:border-gray-300 dark:hover:border-gray-600 transition-colors"
          >
            <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
            </svg>
            GitHub
          </a>
        </div>
      </div>

      {/* ── Platform Overview ─────────────────────────────────────── */}
      <Block title="Platform overview">
        <p className="mb-6 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
          UW students have two imperfect options when researching instructors:
          Rate My Professor, which accepts reviews from anyone, and IASystem,
          whose written feedback is never shared with students. Rate My Husky
          fills that gap — every reviewer authenticates via{" "}
          <Code>@uw.edu</Code> Google Sign-In, anonymous to peers but
          traceable under a formal university policy violation.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-gray-100 dark:divide-gray-700 border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
          <Chip icon={<LockIcon />} label="UW-only access" sub="@uw.edu Google sign-in, server-side token verification" />
          <Chip icon={<SparklesIcon />} label="AI summaries" sub="Gemini 2.5 Flash, generated at 5+ reviews" />
          <Chip icon={<ChartIcon />} label="IASystem data" sub="Official UW ratings surfaced in plain English" />
        </div>
      </Block>

      {/* ── AI Integration ────────────────────────────────────────── */}
      <Block title="AI integration">
        <p className="mb-6 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
          AI gates two load-bearing user flows — not a side panel. Both
          endpoints require a valid <Code>@uw.edu</Code> ID token so API costs
          cannot be incurred by unauthenticated traffic. Fallback: Claude Haiku
          4.5 if Gemini free-tier limits are reached.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-gray-100 dark:divide-gray-700 border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
          <AiCard
            index="01" label="Moderation" route="POST /api/reviews"
            title="Review moderation"
            description="Every review body is sent to Gemini with a JSON-only prompt before any Firestore write. Returns pass/fail + reason. Off-topic submissions route to admin review; a regex pre-filter handles obvious spam before the API call."
          />
          <AiCard
            index="02" label="Summarization" route="GET /api/summary/[id]"
            title="Per-professor summaries"
            description="Samples 5 recent + 5 random verified reviews, builds a scored prompt, calls Gemini, and caches to the professor doc. Only activates at 5+ reviews. A stale nudge appears when 3+ new reviews arrive since last generation."
          />
        </div>
      </Block>

      {/* ── Technical Documentation ───────────────────────────────── */}
      <Block title="Technical documentation">
        <p className="mb-6 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
          A single Next.js 14 (App Router) codebase handles both the React
          frontend and all API routes, deployed to Vercel. Firestore is the
          only database — per-professor embeddings are stored as float arrays,
          cosine similarity computed in the API route.
        </p>
        <table className="w-full text-xs border-collapse mb-6">
          <thead>
            <tr className="border-b border-gray-200 dark:border-gray-700">
              <th className="pb-2 text-left text-[10px] uppercase tracking-widest font-medium text-gray-400 dark:text-gray-500 w-1/3">Layer</th>
              <th className="pb-2 text-left text-[10px] uppercase tracking-widest font-medium text-gray-400 dark:text-gray-500">Choice</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60">
            {[
              ["Frontend + backend", "Next.js 14 (App Router) · React 18 · TypeScript"],
              ["Auth", "Firebase Auth · Google Sign-In · @uw.edu via hd param · server-side token revocation"],
              ["Database", "Firestore · composite doc IDs prevent duplicates · embeddings as float arrays"],
              ["LLM (primary)", "Google Gemini 2.5 Flash · free tier (1,500 req/day, 1M-token context)"],
              ["LLM (backup)", "Claude Haiku 4.5 · Anthropic API · ~$1/M input tokens"],
              ["Deployment", "Vercel · single service for app + /about"],
            ].map(([layer, choice]) => (
              <tr key={layer}>
                <td className="py-2.5 pr-4 font-medium text-gray-700 dark:text-gray-200 align-top">{layer}</td>
                <td className="py-2.5 text-gray-500 dark:text-gray-400">{choice}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Block>

      {/* ── User Guide ────────────────────────────────────────────── */}
      <Block title="User guide">
        <div className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden divide-y divide-gray-100 dark:divide-gray-700">
          {[
            { n: "01", title: "Sign in with your UW Google account", body: "Go to /login and click Sign in with Google. Select your @uw.edu account — any other Google account is rejected. Your token is verified server-side on every request." },
            { n: "02", title: "Browse professors", body: 'Search by name or course code (e.g. "CSS 343"). Use campus pills to filter by Bothell, Seattle, or Tacoma. Results show IASystem rating and a review preview.' },
            { n: "03", title: "Read a professor profile", body: "Profiles show IASystem ratings and peer reviews. Under 5 reviews: verbatim with a Limited data badge. At 5+: AI-generated summary. A Stale nudge appears when 3+ new reviews arrive since last generation." },
            { n: "04", title: "View IASystem ratings", body: "Click 'View IAS Reviews' on any professor profile to see the full IASystem page — trend charts of median ratings over time, course leaderboards, response breakdowns by term, and written evaluation comments." },
            { n: "05", title: "Submit a review", body: "Click Write a review on any profile. Fill in course code, rating (1–5), difficulty, and whether you'd take this professor again. Max 1 review per course per quarter, 3 per 24-hour window." },
            { n: "06", title: "Sign out", body: "Click Sign out in the top navigation bar. Your refresh token is revoked server-side on sign-out." },
          ].map(({ n, title, body }) => (
            <div key={n} className="flex gap-4 px-5 py-4 bg-white dark:bg-gray-800">
              <span className="flex-shrink-0 mt-0.5 text-[10px] font-medium tracking-wide text-husky-purple dark:text-husky-purpleLight bg-husky-purple/10 dark:bg-husky-purple/20 border border-husky-purple/20 dark:border-husky-purple/30 rounded px-1.5 py-0.5 h-fit">
                {n}
              </span>
              <div>
                <p className="text-xs font-medium text-gray-800 dark:text-gray-100 mb-1">{title}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">{body}</p>
              </div>
            </div>
          ))}
        </div>
      </Block>

      {/* ── Team ──────────────────────────────────────────────────── */}
      <Block title="Team">
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-gray-100 dark:divide-gray-700 border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden mb-5">
          {[
            { name: "Alec Situ", email: "alsitu@uw.edu", areas: "Auth · AI summary · dashboard · login page · rate limiting" },
            { name: "Hyobin Yook", email: "hyoyook@uw.edu", areas: "Professor & search pages · review flow · AI moderation · database" },
            { name: "Bennett Anderson", email: "bennetto@uw.edu", areas: "IASystem data · Firebase schema · Darkmode · Security Fixes" },
          ].map(({ name, email, areas }) => (
            <div key={name} className="flex flex-col gap-1 p-5 bg-white dark:bg-gray-800">
              <p className="text-xs font-medium text-gray-800 dark:text-gray-100">{name}</p>
              <p className="text-xs font-mono text-husky-purple dark:text-husky-purpleLight">{email}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">{areas}</p>
            </div>
          ))}
        </div>
        <p className="text-xs text-gray-400 dark:text-gray-500">
          CSS 382 — Design Your Own Project · University of Washington · Spring 2026
        </p>
      </Block>

    </article>
  );
}

/* ── Sub-components ──────────────────────────────────────────────── */

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="bg-white dark:bg-gray-800 px-8 py-8">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-50 mb-5">{title}</h2>
      {children}
    </section>
  );
}

function Code({ children }: { children: React.ReactNode }) {
  return (
    <code className="text-xs bg-gray-100 dark:bg-gray-700 px-1.5 py-0.5 rounded border border-gray-200 dark:border-gray-600">
      {children}
    </code>
  );
}

function Chip({ icon, label, sub }: { icon: React.ReactNode; label: string; sub: string }) {
  return (
    <div className="flex flex-col gap-3 p-5 bg-white dark:bg-gray-800">
      <div className="flex items-center justify-between">
        <span className="text-husky-purple dark:text-husky-purpleLight">{icon}</span>
        <svg className="w-3 h-3 text-gray-300 dark:text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M7 17L17 7M17 7H7M17 7v10" />
        </svg>
      </div>
      <div>
        <p className="text-xs font-medium text-gray-800 dark:text-gray-100">{label}</p>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 leading-relaxed">{sub}</p>
      </div>
    </div>
  );
}

function AiCard({ index, label, title, route, description }: {
  index: string; label: string; title: string; route: string; description: string;
}) {
  return (
    <div className="flex flex-col gap-2 p-5 bg-white dark:bg-gray-800">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-medium uppercase tracking-widest text-husky-purple dark:text-husky-purpleLight">
          {index} — {label}
        </span>
        <code className="text-[10px] bg-gray-100 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded px-1.5 py-0.5 text-gray-500 dark:text-gray-400">
          {route}
        </code>
      </div>
      <p className="text-xs font-medium text-gray-800 dark:text-gray-100">{title}</p>
      <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">{description}</p>
    </div>
  );
}

function LockIcon() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
    </svg>
  );
}
function SparklesIcon() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456z" />
    </svg>
  );
}
function ChartIcon() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
    </svg>
  );
}
