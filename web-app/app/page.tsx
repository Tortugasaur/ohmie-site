"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuthModal } from "@/components/auth/AuthModalContext";
import { ContinueCard } from "@/components/home/ContinueCard";
import { SubjectIcon } from "@/components/home/SubjectIcon";
import { DesktopShell } from "@/components/shell/DesktopShell";
import { trackInteraction } from "@/lib/analytics/posthog";
import { useAuth } from "@/lib/auth/session";
import { fetchCourse, fetchCurriculumManifest } from "@/lib/curriculum/loader";
import type { CourseFile, CurriculumManifest, SectionSummary, SubjectSummary } from "@/lib/curriculum/types";
import {
  COMING_SOON_LABEL,
  FEATURE_GUEST_BREADBOARD,
  isCourseOpenOnWeb,
  isFeatureOpenOnWeb,
  isLabOpenOnWeb,
  isLessonOpenOnWeb,
  isPreviewBuild,
} from "@/lib/readiness/webReadiness";
import { DesktopChapterOneMap } from "@/components/course/DesktopChapterOne";
import { desktopEntryForSource } from "@/lib/readiness/desktopChapter1";
import { lessonsByIdOf, usesDesktopChapter1 } from "@/lib/readiness/useDesktopChapter1";

const CHAPTER_ONE_ID = "basics";
// from=home: the lesson's exit returns here, not to the course page (Darren's review, 2026-12-20).
const FIRST_LESSON_HREF = "/try/electronics?lesson=0&from=home";

const LAB_PREVIEWS = [
  { id: "pcb-explorer", name: "PCB Explorer", detail: "Inspect a board's traces in 3D" },
  { id: "robot-arm", name: "Robot Arm", detail: "Pose joints and see the kinematics" },
  { id: "logic-lab", name: "Logic Lab", detail: "Wire gates and watch signals move" },
];

function ComingSoonChip() {
  return (
    <span className="inline-flex items-center rounded-full border border-[var(--stroke)] bg-[var(--card)] px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--ink-mid)]">
      {COMING_SOON_LABEL}
    </span>
  );
}

/** Home: previews what Ohmie Desktop has, with Electronics Chapter 1 up front. The full catalog is /courses. */
export default function HomePage() {
  const { isSignedIn, loading: authLoading } = useAuth();
  const { openAuthModal } = useAuthModal();
  const [manifest, setManifest] = useState<CurriculumManifest | null>(null);
  const [electronics, setElectronics] = useState<CourseFile | null>(null);

  useEffect(() => {
    let active = true;
    fetchCurriculumManifest()
      .then((data) => active && setManifest(data))
      .catch(() => undefined);
    fetchCourse("electronics")
      .then((data) => active && setElectronics(data))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const electronicsSubject: SubjectSummary | null = useMemo(
    () => manifest?.subjects.find((subject) => subject.id === "electronics") ?? null,
    [manifest],
  );

  const chapterOne = useMemo(() => {
    if (!electronicsSubject) return null;
    const chapter = electronicsSubject.chapters.find((item) => item.id === CHAPTER_ONE_ID);
    if (!chapter) return null;
    const sections = chapter.topicIDs
      .map((topicId) => electronicsSubject.sections.find((section) => section.id === topicId))
      .filter((section): section is SectionSummary => Boolean(section));
    return { chapter, sections };
  }, [electronicsSubject]);

  const titleOf = (lessonId: number) =>
    electronics?.lessons.find((lesson) => lesson.id === lessonId)?.title ?? `Lesson ${lessonId}`;

  const previewSubjects = useMemo(() => {
    const visible = (manifest?.subjects ?? []).filter((subject) => subject.visibleInCatalog !== false);
    const open = visible.filter((subject) => isCourseOpenOnWeb(subject.id));
    const closed = visible.filter((subject) => !isCourseOpenOnWeb(subject.id));
    return [...open, ...closed].slice(0, 6);
  }, [manifest]);

  const breadboardOpen = isFeatureOpenOnWeb(FEATURE_GUEST_BREADBOARD);
  const firstLessonOpen = isLessonOpenOnWeb("electronics", 0);
  // Preview builds: the same desktop Chapter 1 model as the Courses roadmap (15 lessons, four sections).
  const desktopChapterOne = usesDesktopChapter1("electronics");
  const electronicsLessons = useMemo(() => lessonsByIdOf(electronics), [electronics]);
  const chapterTwoName = useMemo(() => {
    const chapters = electronicsSubject?.chapters ?? [];
    const index = chapters.findIndex((c) => c.id === CHAPTER_ONE_ID);
    return index >= 0 ? (chapters[index + 1]?.name ?? null) : null;
  }, [electronicsSubject]);
  // Preview builds use the desktop Section 1 name for the Switch it on bench (Collin, 2026-12-20).
  const firstLessonTitle = isPreviewBuild() ? (desktopEntryForSource("electronics", 0)?.title ?? "Switch it on") : "Switch it on";

  return (
    <DesktopShell>
      <div className="space-y-10">
        {/* Electronics Chapter 1: the way in */}
        <section aria-labelledby="chapter-one-heading" className="ohmie-card overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-7 p-6 sm:p-8 space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--stroke)] bg-[var(--electric-tint)] px-3.5 py-1.5 text-xs font-extrabold tracking-wide text-[var(--electric-dk)]">
                <span className="h-2 w-2 rounded-full bg-[var(--electric)]" aria-hidden="true" />
                <span>Electronics · Chapter 1</span>
              </div>
              <h1 id="chapter-one-heading" className="text-4xl sm:text-5xl font-black tracking-tight text-[var(--navy)] leading-[1.06]">
                {firstLessonTitle}
              </h1>
              <p className="text-lg text-[var(--ink-mid)] leading-relaxed max-w-xl">
                Your first lesson is a live circuit on your desk: flip the switch, watch the charges drift, then find
                and fix a dead lamp yourself.
              </p>
              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                {firstLessonOpen ? (
                  <Link
                    href={FIRST_LESSON_HREF}
                    onClick={() => trackInteraction("home", "chapter_one_start", { lessonId: 0 })}
                    className="ohmie-btn-primary px-6 py-3.5 text-base no-underline"
                  >
                    <span>{isSignedIn ? "Start the lesson" : "Try the first lesson free"}</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                ) : (
                  <button
                    type="button"
                    aria-disabled="true"
                    onClick={(event) => event.preventDefault()}
                    className="rounded-xl border-2 border-dashed border-[var(--stroke)] bg-[var(--cream)] px-6 py-3.5 text-base font-extrabold text-[var(--ink-mid)] cursor-not-allowed"
                  >
                    {COMING_SOON_LABEL}
                  </button>
                )}
                <Link
                  href="/course/electronics"
                  onClick={() => trackInteraction("home", "chapter_one_roadmap")}
                  className="ohmie-btn-outline px-5 py-3.5 text-base no-underline"
                >
                  See Chapter 1
                </Link>
                {!authLoading && !isSignedIn && (
                  <button
                    type="button"
                    onClick={() => {
                      trackInteraction("home", "sign_in_open");
                      openAuthModal({ mode: "signin", nextPath: "/" });
                    }}
                    className="px-3 py-3 text-sm font-extrabold text-[var(--electric-dk)] hover:text-[var(--navy)] bg-transparent border-0 cursor-pointer"
                  >
                    I already have an account
                  </button>
                )}
              </div>
            </div>

            {/* Chapter 1 at a glance */}
            <div className="lg:col-span-5 border-t-2 lg:border-t-0 lg:border-l-2 border-[var(--stroke)] bg-[var(--cream)] p-6 sm:p-7">
              {desktopChapterOne ? (
                <DesktopChapterOneMap
                  chapterName={chapterOne?.chapter.name ?? "Basics"}
                  lessonsById={electronicsLessons}
                  hrefFor={(lessonId) => (lessonId === 0 ? FIRST_LESSON_HREF : `/learn/${lessonId}?from=home`)}
                  nextChapterName={chapterTwoName}
                />
              ) : (
              <>
              <h2 className="text-xs font-black uppercase tracking-wider text-[var(--ink-mid)]">
                {chapterOne?.chapter.name ?? "Basics"} · 18 lessons
              </h2>
              <ol className="mt-3 space-y-3" aria-label="Electronics Chapter 1 lessons">
                {(chapterOne?.sections ?? []).map((section) => (
                  <li key={section.id}>
                    <div className="text-sm font-black text-[var(--navy)]">{section.name}</div>
                    <ul className="mt-1.5 flex flex-wrap gap-1.5">
                      {section.lessonIDs.map((lessonId) => {
                        const open = isLessonOpenOnWeb("electronics", lessonId);
                        const title = titleOf(lessonId);
                        return open ? (
                          <li key={lessonId}>
                            <Link
                              href={lessonId === 0 ? FIRST_LESSON_HREF : `/learn/${lessonId}`}
                              className="inline-flex items-center gap-1 rounded-full border-2 border-[var(--electric)] bg-[var(--card)] px-2.5 py-1 text-xs font-extrabold text-[var(--electric-dk)] no-underline"
                            >
                              {title}
                            </Link>
                          </li>
                        ) : (
                          <li
                            key={lessonId}
                            aria-label={`${title}. ${COMING_SOON_LABEL}`}
                            data-readiness="coming-soon"
                            className="inline-flex items-center rounded-full border border-dashed border-[var(--stroke)] bg-[var(--card)] px-2.5 py-1 text-xs font-bold text-[var(--ink-mid)]"
                          >
                            {title}
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                ))}
              </ol>
              <p className="mt-4 text-xs font-bold text-[var(--ink-mid)]">
                Dashed lessons are {COMING_SOON_LABEL.toLowerCase()}. They open here as each one is finished.
              </p>
              </>
              )}
            </div>
          </div>
        </section>

        {isSignedIn && manifest && <ContinueCard manifest={manifest} />}

        {/* Courses preview */}
        <section aria-labelledby="home-courses-heading" className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <h2 id="home-courses-heading" className="text-2xl font-black tracking-tight text-[var(--navy)]">
              Courses
            </h2>
            <Link href="/courses" className="text-sm font-extrabold text-[var(--electric-dk)] no-underline hover:underline">
              See all courses
            </Link>
          </div>
          <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {previewSubjects.map((subject) => {
              const open = isCourseOpenOnWeb(subject.id);
              const tint = subject.tintHex ?? "#2EA8E6";
              const body = (
                <>
                  <span
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white ${open ? "" : "grayscale opacity-60"}`}
                    style={{ backgroundColor: tint }}
                    aria-hidden="true"
                  >
                    <SubjectIcon icon={subject.icon} size={20} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className={`block text-base font-black ${open ? "text-[var(--navy)]" : "text-[var(--ink-mid)]"}`}>
                      {subject.name}
                    </span>
                    <span className="block text-xs font-bold text-[var(--ink-mid)] truncate">{subject.blurb}</span>
                  </span>
                  {!open && <ComingSoonChip />}
                </>
              );
              return (
                <li key={subject.id}>
                  {open ? (
                    <Link
                      href={`/course/${subject.id}`}
                      className="ohmie-card flex items-center gap-3 p-4 no-underline hover:border-[var(--electric)]"
                    >
                      {body}
                    </Link>
                  ) : (
                    <div
                      aria-label={`${subject.name}. ${COMING_SOON_LABEL}`}
                      data-readiness="coming-soon"
                      className="ohmie-card flex items-center gap-3 p-4 border-dashed bg-[var(--cream)]"
                    >
                      {body}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        {/* 3D labs and the breadboard simulator, previewed until each is checked on desktop */}
        <section aria-labelledby="home-labs-heading" className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <h2 id="home-labs-heading" className="text-2xl font-black tracking-tight text-[var(--navy)]">
              3D labs and simulators
            </h2>
            <Link href="/labs" className="text-sm font-extrabold text-[var(--electric-dk)] no-underline hover:underline">
              Open the labs hub
            </Link>
          </div>
          <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {LAB_PREVIEWS.map((lab) => {
              const open = isLabOpenOnWeb(lab.id);
              return (
                <li key={lab.id}>
                  {open ? (
                    <Link href={`/labs/${lab.id}`} className="ohmie-card block p-4 h-full no-underline">
                      <span className="block text-base font-black text-[var(--navy)]">{lab.name}</span>
                      <span className="block mt-1 text-xs font-bold text-[var(--ink-mid)]">{lab.detail}</span>
                    </Link>
                  ) : (
                    <div
                      aria-label={`${lab.name}. ${COMING_SOON_LABEL}`}
                      data-readiness="coming-soon"
                      className="ohmie-card h-full p-4 border-dashed bg-[var(--cream)] space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-base font-black text-[var(--ink-mid)]">{lab.name}</span>
                        <ComingSoonChip />
                      </div>
                      <span className="block text-xs font-bold text-[var(--ink-mid)]">{lab.detail}</span>
                    </div>
                  )}
                </li>
              );
            })}
            <li>
              <div
                aria-label={`Breadboard simulator. ${breadboardOpen ? "Free for guests" : COMING_SOON_LABEL}`}
                data-readiness={breadboardOpen ? "open" : "coming-soon"}
                className="ohmie-card h-full p-4 border-dashed bg-[var(--cream)] space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-base font-black text-[var(--ink-mid)]">Breadboard simulator</span>
                  <ComingSoonChip />
                </div>
                <span className="block text-xs font-bold text-[var(--ink-mid)]">
                  Wire real parts on a virtual breadboard. Free for guests once its wiring is checked.
                </span>
              </div>
            </li>
          </ul>
        </section>
      </div>
    </DesktopShell>
  );
}
