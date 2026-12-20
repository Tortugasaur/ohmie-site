"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CourseRoadmap } from "@/components/course/CourseRoadmap";
import { ComingSoonPanel } from "@/components/shell/ComingSoonPanel";
import { DesktopShell } from "@/components/shell/DesktopShell";
import { SlowLoadNotice } from "@/components/shell/SlowLoadNotice";
import { isCourseOpenOnWeb } from "@/lib/readiness/webReadiness";
import { fetchCourse, fetchCurriculumManifest } from "@/lib/curriculum/loader";
import type { CourseFile, SubjectSummary } from "@/lib/curriculum/types";

function RoadmapLoadingSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading course roadmap">
      <div className="h-4 w-36 rounded-md bg-[var(--cream-deep)] animate-pulse" />
      <SlowLoadNotice />
      <div className="ohmie-card p-6 space-y-4">
        <div className="flex items-center gap-4">
          <div className="h-14 w-14 rounded-2xl bg-[var(--cream-deep)] animate-pulse" />
          <div className="space-y-2 flex-1">
            <div className="h-7 w-56 rounded-lg bg-[var(--cream-deep)] animate-pulse" />
            <div className="h-4 w-96 max-w-full rounded-md bg-[var(--cream)] animate-pulse" />
          </div>
        </div>
        <div className="h-2.5 w-72 rounded-full bg-[var(--cream)] animate-pulse" />
      </div>
      {Array.from({ length: 2 }).map((_, idx) => (
        <div key={idx} className="ohmie-card p-6 space-y-4">
          <div className="h-5 w-48 rounded-lg bg-[var(--cream-deep)] animate-pulse" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {Array.from({ length: 4 }).map((__, j) => (
              <div
                key={j}
                className="h-16 rounded-2xl bg-[var(--cream)] animate-pulse"
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function CoursePage() {
  const params = useParams<{ subjectId?: string | string[] }>();
  const rawSubjectId = Array.isArray(params?.subjectId)
    ? params.subjectId[0]
    : params?.subjectId;
  const subjectId = rawSubjectId ? decodeURIComponent(rawSubjectId) : "";

  const [subject, setSubject] = useState<SubjectSummary | null>(null);
  const [course, setCourse] = useState<CourseFile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState<boolean>(false);

  const loadData = useCallback(async () => {
    if (!subjectId) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setNotFound(false);

    try {
      const manifest = await fetchCurriculumManifest();
      const matchedSubject =
        manifest.subjects.find((item) => item.id === subjectId) ?? null;

      if (!matchedSubject) {
        setSubject(null);
        setCourse(null);
        setNotFound(true);
        setLoading(false);
        return;
      }

      setSubject(matchedSubject);

      if (matchedSubject.coverage.lessons === 0) {
        setCourse({
          schemaVersion: manifest.schemaVersion,
          subjectID: matchedSubject.id,
          subjectName: matchedSubject.name,
          lessons: [],
        });
        setLoading(false);
        return;
      }

      const loadedCourse = await fetchCourse(subjectId);
      setCourse(loadedCourse);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load this course right now.",
      );
    } finally {
      setLoading(false);
    }
  }, [subjectId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Readiness gate: an unopened course shows Coming soon and never renders its roadmap.
  if (subjectId && !isCourseOpenOnWeb(subjectId)) {
    return (
      <DesktopShell>
        <ComingSoonPanel
          title={subject?.name ?? "This course"}
          body="This course is not on Ohmie Desktop yet. Electronics Chapter 1 is open now."
          backHref="/course/electronics"
          backLabel="Open Electronics"
        />
      </DesktopShell>
    );
  }

  return (
    <DesktopShell>
      <div>
        {loading && <RoadmapLoadingSkeleton />}

        {!loading && notFound && (
          <div className="ohmie-card p-8 text-center space-y-4 max-w-lg mx-auto">
            <h1 className="text-2xl font-black text-[var(--navy)]">
              Course not found
            </h1>
            <p className="text-sm text-[var(--ink-mid)]">
              We couldn&apos;t find a course matching{" "}
              <code className="font-extrabold text-[var(--navy)]">{subjectId || "(empty)"}</code>.
            </p>
            <div>
              <Link
                href="/courses"
                className="ohmie-btn-primary px-5 py-2.5 text-sm no-underline"
              >
                Back to Course Catalog
              </Link>
            </div>
          </div>
        )}

        {!loading && !notFound && error && (
          <div className="ohmie-card p-8 text-center space-y-4 max-w-lg mx-auto">
            <h1 className="text-xl font-black text-[var(--navy)]">
              Couldn&apos;t load {subject?.name ?? "course"}
            </h1>
            <p className="text-sm text-[var(--ink-mid)]">{error}</p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => void loadData()}
                className="ohmie-btn-primary px-5 py-2.5 text-sm"
              >
                Try Again
              </button>
              <Link
                href="/courses"
                className="ohmie-btn-outline px-4 py-2.5 text-sm no-underline"
              >
                Back to Courses
              </Link>
            </div>
          </div>
        )}

        {!loading && !notFound && !error && subject && course && (
          <CourseRoadmap subject={subject} course={course} />
        )}
      </div>
    </DesktopShell>
  );
}
