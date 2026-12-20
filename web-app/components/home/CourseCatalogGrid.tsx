"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { SubjectIcon } from "@/components/home/SubjectIcon";
import {
  getSubjectCompletionStats,
  partitionCatalogSubjects,
  type CatalogFilter,
} from "@/components/home/catalogHelpers";
import { trackInteraction } from "@/lib/analytics/posthog";
import {
  IOS_ONLY_BADGE_LABEL,
  type CurriculumManifest,
  type SubjectSummary,
} from "@/lib/curriculum/types";
import { useProgress } from "@/lib/sync/progressContext";
import { COMING_SOON_LABEL, isCourseOpenOnWeb, openLessonKeys } from "@/lib/readiness/webReadiness";

export interface CourseCatalogGridProps {
  manifest: CurriculumManifest;
}

interface CourseCardProps {
  subject: SubjectSummary;
  completedLessons: readonly number[];
  isPlayableSection: boolean;
}

function CourseCard({
  subject,
  completedLessons,
  isPlayableSection,
}: CourseCardProps) {
  const tintHex = subject.tintHex ?? "#2EA8E6";
  const stats = useMemo(
    () => getSubjectCompletionStats(subject, completedLessons),
    [subject, completedLessons],
  );

  const isHiddenPreview = subject.visibleInCatalog === false;
  const w1 = subject.coverage.wave1ReadyLessons;
  const total = stats.totalLessons;

  const openLessons = openLessonKeys().filter((key) => key.subjectId === subject.id).length;
  const courseOpen = isPlayableSection && isCourseOpenOnWeb(subject.id);
  const playableBadgeText =
    openLessons > 0
      ? `${openLessons} ${openLessons === 1 ? "lesson" : "lessons"} on desktop`
      : IOS_ONLY_BADGE_LABEL;
  void w1;

  if (!courseOpen) {
    // Coming soon: readable, visibly grayed, and not a link, so no click or key opens the roadmap.
    return (
      <article
        aria-label={`${subject.name}. ${IOS_ONLY_BADGE_LABEL}`}
        data-readiness="coming-soon"
        className="ohmie-card flex flex-col overflow-hidden border-dashed bg-[var(--cream)]"
      >
        <div className="h-1.5 w-full shrink-0 bg-[var(--cream-deep)]" />
        <div className="p-5 flex-1 flex flex-col gap-3.5">
          <div className="flex items-start justify-between gap-3">
            <span
              className="inline-flex h-11 w-11 items-center justify-center rounded-2xl text-white shrink-0 grayscale opacity-60"
              style={{ backgroundColor: tintHex }}
              aria-hidden="true"
            >
              <SubjectIcon icon={subject.icon} size={22} />
            </span>
            <span className="inline-flex items-center rounded-full border border-[var(--stroke)] bg-[var(--card)] px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--ink-mid)]">
              {IOS_ONLY_BADGE_LABEL}
            </span>
          </div>
          <div className="flex-1 space-y-1.5">
            <h3 className="text-lg font-black tracking-tight text-[var(--ink-mid)]">{subject.name}</h3>
            <p className="text-sm text-[var(--ink-mid)] leading-snug line-clamp-2">{subject.blurb}</p>
          </div>
          <div className="text-xs font-bold text-[var(--ink-mid)] tabular-nums">
            {total} {total === 1 ? "lesson" : "lessons"} · on iOS now
          </div>
        </div>
      </article>
    );
  }

  return (
    <Link
      href={`/course/${subject.id}`}
      onClick={() =>
        trackInteraction("home", "course_card_open", {
          subjectId: subject.id,
        })
      }
      className={`ohmie-card group flex flex-col overflow-hidden no-underline transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--electric)] ${
        isPlayableSection ? "" : "opacity-95 hover:opacity-100"
      }`}
    >
      {/* Subject tint bar */}
      <div
        className="h-1.5 w-full shrink-0"
        style={{ backgroundColor: tintHex }}
      />

      <div className="p-5 flex-1 flex flex-col gap-3.5">
        {/* Icon & status pills */}
        <div className="flex items-start justify-between gap-3">
          <span
            className="inline-flex h-11 w-11 items-center justify-center rounded-2xl text-white shrink-0 shadow-xs"
            style={{ backgroundColor: tintHex }}
          >
            <SubjectIcon icon={subject.icon} size={22} />
          </span>

          <div className="flex flex-wrap justify-end gap-1.5">
            {isHiddenPreview && (
              <span className="inline-flex items-center rounded-full bg-[var(--amber-tint)] border border-[var(--amber)] px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--amber-text)]">
                Hidden Catalog Preview
              </span>
            )}
            {stats.completedCount > 0 && (
              <span className="inline-flex items-center rounded-full bg-[var(--leaf-tint)] px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--leaf-text)] tabular-nums">
                {stats.completedCount} done
              </span>
            )}
          </div>
        </div>

        {/* Title & blurb */}
        <div className="flex-1 space-y-1.5">
          <h3 className="text-lg font-black tracking-tight text-[var(--navy)] group-hover:text-[var(--electric-dk)] transition-colors">
            {subject.name}
          </h3>
          <p className="text-sm text-[var(--ink-mid)] leading-snug line-clamp-2">
            {subject.blurb}
          </p>
        </div>

        {/* Completion bar */}
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-xs font-bold text-[var(--ink-soft)]">
            <span className="tabular-nums">
              {stats.completedCount > 0
                ? `${stats.completedCount} / ${total} completed`
                : `${total} ${total === 1 ? "lesson" : "lessons"}`}
            </span>
            {stats.completedCount > 0 && (
              <span className="tabular-nums font-extrabold text-[var(--leaf-text)]">
                {stats.percent}%
              </span>
            )}
          </div>
          <div className="h-1.5 w-full rounded-full bg-[var(--cream-deep)] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${stats.percent}%`,
                backgroundColor:
                  stats.completedCount > 0 ? "var(--leaf)" : tintHex,
              }}
            />
          </div>
        </div>

        {/* Playability badge */}
        <div className="pt-1 flex items-center justify-between gap-2">
          {openLessons > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--electric-tint)] px-3 py-1 text-xs font-extrabold text-[var(--electric-dk)]">
              <span
                className="h-1.5 w-1.5 rounded-full bg-[var(--electric)]"
                aria-hidden="true"
              />
              <span>{playableBadgeText}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--cream)] border border-[var(--stroke)] px-3 py-1 text-xs font-bold text-[var(--ink-mid)]">
              <span>{IOS_ONLY_BADGE_LABEL}</span>
            </span>
          )}

          <span
            className="text-[var(--ink-soft)] group-hover:text-[var(--electric-dk)] group-hover:translate-x-0.5 transition-all"
            aria-hidden="true"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M9 6l6 6-6 6" />
            </svg>
          </span>
        </div>
      </div>
    </Link>
  );
}

export function CourseCatalogGrid({ manifest }: CourseCatalogGridProps) {
  const searchParams = useSearchParams();
  const { snapshot } = useProgress();
  const [filter, setFilter] = useState<CatalogFilter>("all");

  const includeHidden = searchParams.get("all") === "1";

  // Readiness source decides which courses open (lib/readiness/webReadiness.ts); everything else is Coming soon.
  const { playable, comingToWeb, totalVisible } = useMemo(() => {
    const groups = partitionCatalogSubjects(manifest.subjects, includeHidden);
    const visible = [...groups.playable, ...groups.comingToWeb];
    return {
      playable: visible.filter((subject) => isCourseOpenOnWeb(subject.id)),
      comingToWeb: visible.filter((subject) => !isCourseOpenOnWeb(subject.id)),
      totalVisible: groups.totalVisible,
    };
  }, [manifest.subjects, includeHidden]);

  const filterOptions: Array<{
    id: CatalogFilter;
    label: string;
    count: number;
  }> = [
    { id: "all", label: "All", count: totalVisible },
    { id: "playable", label: "Open on Desktop", count: playable.length },
    { id: "coming", label: COMING_SOON_LABEL, count: comingToWeb.length },
  ];

  const handleSelectFilter = (next: CatalogFilter) => {
    setFilter(next);
    trackInteraction("home", "catalog_filter", { filter: next });
  };

  const showPlayableSection =
    (filter === "all" || filter === "playable") && playable.length > 0;
  const showComingSection =
    (filter === "all" || filter === "coming") && comingToWeb.length > 0;

  return (
    <section id="courses" aria-labelledby="courses-heading" className="space-y-8">
      {/* Header & filter pills */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1
            id="courses-heading"
            className="text-2xl font-black tracking-tight text-[var(--navy)]"
          >
            Courses
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-mid)]">
            Interactive engineering tracks synced with your Ohmie iOS progress.
          </p>
        </div>

        <div
          className="inline-flex flex-wrap items-center gap-2"
          role="tablist"
          aria-label="Filter courses"
        >
          {filterOptions.map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectFilter(opt.id)}
                className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-colors cursor-pointer border-2 ${
                  active
                    ? "bg-[var(--electric)] border-[var(--electric-dk)] text-white"
                    : "bg-[var(--card)] border-[var(--stroke)] text-[var(--ink-mid)] hover:bg-[var(--cream)] hover:text-[var(--navy)]"
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-[var(--cream)] text-[var(--ink-soft)]"
                  }`}
                >
                  {opt.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {includeHidden && (
        <div className="rounded-2xl border-2 border-[var(--amber)] bg-[var(--amber-tint)] px-4 py-3 text-xs font-extrabold text-[var(--amber-text)]">
          Showing hidden catalog subjects via <code>?all=1</code> preview mode.
        </div>
      )}

      {/* Playable on Web courses */}
      {showPlayableSection && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-[var(--electric-dk)]">
              Open on Desktop ({playable.length})
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {playable.map((subject) => (
              <CourseCard
                key={subject.id}
                subject={subject}
                completedLessons={snapshot.completedLessons}
                isPlayableSection={true}
              />
            ))}
          </div>
        </div>
      )}

      {/* Available on iOS · Coming to web */}
      {showComingSection && (
        <div className="space-y-4 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-[var(--stroke)] pt-6">
            <div>
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-[var(--ink-mid)]">
                {IOS_ONLY_BADGE_LABEL} ({comingToWeb.length})
              </h3>
              <p className="mt-0.5 text-xs text-[var(--ink-soft)]">
                Each course opens on desktop once its lessons are finished and checked.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {comingToWeb.map((subject) => (
              <CourseCard
                key={subject.id}
                subject={subject}
                completedLessons={snapshot.completedLessons}
                isPlayableSection={false}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
