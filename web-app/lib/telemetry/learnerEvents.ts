// Feeds web lesson sittings directly into Supabase `learner_events` via the existing
// `learner_log_app_events` RPC so web learners show up in `learner_records` and the
// School / Enterprise Teacher Dashboard (`org_roster_progress`, `org_student_detail`).

import type { SupabaseClient } from "@supabase/supabase-js";

export interface WebLessonSessionEvent {
  /** Idempotent client-generated UUID per sitting (deduped by `data->>'id'` in Postgres). */
  id: string;
  lessonId: number;
  sectionId?: string;
  seconds: number;
  stepsDone: number;
  stepCount: number;
  firstTry: number;
  wrong: number;
  hints: number;
  finished: boolean;
  reached: number;
  mode?: "lesson" | "practice" | "preview";
}

export async function logWebLessonSession(
  supabase: SupabaseClient,
  event: WebLessonSessionEvent,
): Promise<{ error: Error | null }> {
  const payload = [
    {
      id: event.id,
      kind: "lesson_session",
      lesson_id: event.lessonId,
      section_id: event.sectionId ?? null,
      seconds: Math.max(0, Math.round(event.seconds)),
      steps_done: event.stepsDone,
      step_count: event.stepCount,
      first_try: event.firstTry,
      wrong: event.wrong,
      hints: event.hints,
      finished: event.finished,
      reached: event.reached,
      mode: event.mode ?? "lesson",
      platform: "web",
    },
  ];
  const { error } = await supabase.rpc("learner_log_app_events", { p_events: payload });
  return { error: error ? new Error(error.message) : null };
}
