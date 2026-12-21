"use client";

import Link from "next/link";
import { LessonNode } from "@/components/course/LessonNode";
import type { LessonNodeState } from "@/components/home/catalogHelpers";
import { isLessonPlayableOnWeb } from "@/lib/curriculum/engines";
import { IOS_ONLY_BADGE_LABEL, type Lesson } from "@/lib/curriculum/types";
import {
  DESKTOP_CHAPTER_1,
  DESKTOP_CHAPTER_1_ENTRIES,
  type DesktopChapter1Entry,
  type DesktopLessonKey,
} from "@/lib/readiness/desktopChapter1";
import { sourceLessonOf } from "@/lib/readiness/useDesktopChapter1";

/** An entry opens only through its source lesson's readiness; desktop-only entries stay Coming soon. */
export function desktopEntryLesson(entry: DesktopChapter1Entry, lessonsById: ReadonlyMap<number, Lesson>): Lesson | null {
  const lesson = sourceLessonOf(entry, lessonsById);
  return lesson && isLessonPlayableOnWeb(lesson) ? lesson : null;
}

export function desktopEntryState(
  entry: DesktopChapter1Entry,
  lessonsById: ReadonlyMap<number, Lesson>,
  isComplete: (key: DesktopLessonKey) => boolean,
  nextUpLessonId: number | null,
): LessonNodeState {
  const lesson = desktopEntryLesson(entry, lessonsById);
  if (!lesson) return "ios_only";
  if (isComplete(entry.key)) return "completed";
  if (nextUpLessonId === lesson.id) return "next_up";
  return "playable";
}

/** Counts for the course header: 15 lessons, how many are open and how many are done (isolated store only). */
export function desktopChapterOneTotals(
  lessonsById: ReadonlyMap<number, Lesson>,
  isComplete: (key: DesktopLessonKey) => boolean,
): { total: number; playable: number; completed: number } {
  let playable = 0;
  let completed = 0;
  for (const entry of DESKTOP_CHAPTER_1_ENTRIES) {
    if (!desktopEntryLesson(entry, lessonsById)) continue;
    playable += 1;
    if (isComplete(entry.key)) completed += 1;
  }
  return { total: DESKTOP_CHAPTER_1_ENTRIES.length, playable, completed };
}

export interface DesktopChapterOneRoadmapProps {
  chapterName: string;
  chapterBlurb?: string;
  chapterTint: string;
  lessonsById: ReadonlyMap<number, Lesson>;
  isComplete: (key: DesktopLessonKey) => boolean;
  nextUpLessonId: number | null;
  startLabel: string;
  onOpen: (lesson: Lesson, state: LessonNodeState) => void;
}

/** Courses roadmap: Chapter 1 as the four desktop sections, lessons numbered 1-15. */
export function DesktopChapterOneRoadmap(props: DesktopChapterOneRoadmapProps) {
  const { chapterName, chapterBlurb, chapterTint, lessonsById, isComplete, nextUpLessonId, startLabel, onOpen } = props;
  return (
    <section className="space-y-5" data-desktop-chapter="1" aria-labelledby="desktop-ch1-heading">
      <div className="flex items-center gap-3">
        <span
          className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-xs font-black text-white shrink-0"
          style={{ backgroundColor: chapterTint }}
        >
          1
        </span>
        <div>
          <h2 id="desktop-ch1-heading" className="text-xl font-black tracking-tight text-[var(--navy)]">
            {chapterName} · {DESKTOP_CHAPTER_1_ENTRIES.length} lessons
          </h2>
          {chapterBlurb ? <p className="text-sm text-[var(--ink-mid)]">{chapterBlurb}</p> : null}
        </div>
      </div>

      <div className="space-y-5">
        {DESKTOP_CHAPTER_1.map((section) => {
          const done = section.entries.filter((e) => desktopEntryState(e, lessonsById, isComplete, null) === "completed").length;
          return (
            <div key={section.id} className="ohmie-card p-5 space-y-4" data-section={section.id}>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[var(--stroke)] pb-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-soft)]">
                      Section {section.number}
                    </span>
                    {done === section.entries.length ? (
                      <span className="inline-flex items-center rounded-full bg-[var(--leaf-tint)] px-2 py-0.5 text-[11px] font-extrabold text-[var(--leaf-text)]">
                        Complete
                      </span>
                    ) : null}
                  </div>
                  <h3 className="text-lg font-black text-[var(--navy)]">{section.title}</h3>
                  <p className="text-sm text-[var(--ink-mid)] leading-relaxed max-w-3xl">{section.subtitle}</p>
                </div>
                <span className="shrink-0 self-start rounded-full bg-[var(--cream)] border border-[var(--stroke)] px-2.5 py-1 text-xs font-extrabold text-[var(--navy)] tabular-nums">
                  {done}/{section.entries.length} done
                </span>
              </div>
              <ol className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 list-none p-0 m-0" aria-label={`Section ${section.number}: ${section.title}`}>
                {section.entries.map((entry) => {
                  const state = desktopEntryState(entry, lessonsById, isComplete, nextUpLessonId);
                  const lesson = desktopEntryLesson(entry, lessonsById);
                  return (
                    <li key={entry.key} data-desktop-key={entry.key}>
                      <LessonNode
                        state={state}
                        position={entry.number}
                        title={entry.title}
                        startLabel={startLabel}
                        onOpen={() => (lesson ? onOpen(lesson, state) : undefined)}
                      />
                    </li>
                  );
                })}
              </ol>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export interface DesktopChapterOneMapProps {
  chapterName: string;
  lessonsById: ReadonlyMap<number, Lesson>;
  /** Where an open entry starts from Home (the source lesson id is passed in). */
  hrefFor: (lessonId: number) => string;
  nextChapterName: string | null;
}

/** Home's compact Chapter 1 map: the same four sections, titles, subtitles, numbers and gates as the roadmap. */
export function DesktopChapterOneMap({ chapterName, lessonsById, hrefFor, nextChapterName }: DesktopChapterOneMapProps) {
  return (
    <div data-desktop-chapter="1">
      <h2 className="text-xs font-black uppercase tracking-wider text-[var(--ink-mid)]">
        {chapterName} · {DESKTOP_CHAPTER_1_ENTRIES.length} lessons
      </h2>
      <ol className="mt-3 space-y-3" aria-label="Electronics Chapter 1 lessons">
        {DESKTOP_CHAPTER_1.map((section) => (
          <li key={section.id} data-section={section.id}>
            <div className="text-sm font-black text-[var(--navy)]">
              <span className="text-[var(--ink-soft)]">Section {section.number} · </span>
              {section.title}
            </div>
            <p className="text-xs text-[var(--ink-mid)] leading-snug">{section.subtitle}</p>
            <ol className="mt-1.5 flex flex-wrap gap-1.5 list-none p-0">
              {section.entries.map((entry) => {
                const lesson = desktopEntryLesson(entry, lessonsById);
                const label = `${entry.number}. ${entry.title}`;
                return lesson ? (
                  <li key={entry.key} data-desktop-key={entry.key}>
                    <Link
                      href={hrefFor(lesson.id)}
                      className="inline-flex items-center gap-1 rounded-full border-2 border-[var(--cta)] bg-[var(--card)] px-2.5 py-1 text-xs font-extrabold text-[var(--cta-dk)] no-underline"
                    >
                      {label}
                    </Link>
                  </li>
                ) : (
                  <li
                    key={entry.key}
                    data-desktop-key={entry.key}
                    aria-label={`${label}. ${IOS_ONLY_BADGE_LABEL}`}
                    data-readiness="coming-soon"
                    className="inline-flex items-center rounded-full border border-dashed border-[var(--stroke)] bg-[var(--card)] px-2.5 py-1 text-xs font-bold text-[var(--ink-mid)]"
                  >
                    {label}
                  </li>
                );
              })}
            </ol>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-xs font-bold text-[var(--ink-mid)]">
        Dashed lessons are {IOS_ONLY_BADGE_LABEL.toLowerCase()}.
        {nextChapterName ? ` Then Chapter 2: ${nextChapterName}.` : ""}
      </p>
    </div>
  );
}
