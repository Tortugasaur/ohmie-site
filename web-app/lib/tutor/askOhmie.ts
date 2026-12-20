// Headless client for Ask Ohmie (`supabase/functions/question-help`).
// Pure TypeScript with injectable `fetchImpl` so every COPPA gate, progressive hint stage,
// and server status code can be unit-tested deterministically.

const DEFAULT_SUPABASE_URL = "https://jhgafhzojobqbiubqhef.supabase.co";
const MAX_HISTORY_TURNS = 8;
const STUCK_FROM_ASK = 3;
const DEFAULT_DAILY_LIMIT = 40;
const DEFAULT_THREAD_LIMIT = 6;

export type TutorMode = "hint" | "explain" | "glossary";

export type TutorMessage = {
  role: "user" | "assistant";
  content: string;
};

export type TutorPageKind =
  | "choice"
  | "true_false"
  | "calculate"
  | "match"
  | "slider"
  | "drag"
  | "order"
  | "spot"
  | "sort"
  | "blank"
  | "bands"
  | "code"
  | "bench"
  | "teaching"
  | "build";

export type CoppaStatus = "unknown" | "confirmed_13_plus" | "under_13";

export interface AskOhmieContext {
  lessonID?: number;
  lessonTitle?: string;
  courseTitle?: string;
  question?: string;
  options?: string[];
  concept?: string;
  pageKind?: TutorPageKind;
  authoredHint?: string;
  term?: string;
  definition?: string;
  example?: string;
}

export interface QuestionHelpRequestBody {
  mode: TutorMode;
  messages: TutorMessage[];
  lessonID?: number;
  lessonTitle?: string;
  courseTitle?: string;
  question?: string;
  options?: string[];
  concept?: string;
  pageKind?: TutorPageKind;
  authoredHint?: string;
  term?: string;
  definition?: string;
  example?: string;
}

export interface AskOhmieSuccess {
  ok: true;
  reply: string;
  remainingToday: number;
  dailyLimit: number;
  threadLimit: number;
  variant: string;
  stage: "nudge" | "step" | "worked" | null;
}

export type AskOhmieErrorCode =
  | "coppa_blocked"
  | "coppa_required"
  | "unauthorized"
  | "pro_required"
  | "thread_limit"
  | "too_fast"
  | "daily_limit"
  | "network"
  | "server";

export interface AskOhmieFailure {
  ok: false;
  code: AskOhmieErrorCode;
  message: string;
  remainingToday?: number;
  dailyLimit?: number;
  threadLimit?: number;
}

export type AskOhmieResult = AskOhmieSuccess | AskOhmieFailure;

export interface AskOhmieInput {
  mode: TutorMode;
  messages: TutorMessage[];
  context: AskOhmieContext;
  accessToken: string | null;
  coppaStatus: CoppaStatus;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  fetchImpl?: typeof fetch;
}

/**
 * Maps a curriculum `stepType` (and optional `quiz.kind`) to the exact `PAGE_KINDS`
 * key accepted by `supabase/functions/question-help/prompt.ts`.
 */
export function mapStepTypeToPageKind(stepType: string, quizKind?: string): TutorPageKind {
  const step = stepType.trim().toLowerCase();
  const kind = (quizKind ?? "").trim().toLowerCase();

  if (step === "quiz") {
    if (kind === "truefalse" || kind === "true_false") return "true_false";
    if (kind === "calculate") return "calculate";
    if (kind === "match") return "match";
    return "choice";
  }

  switch (step) {
    case "choice":
    case "multiplechoice":
      return "choice";
    case "true_false":
    case "truefalse":
      return "true_false";
    case "calculate":
      return "calculate";
    case "match":
      return "match";
    case "slider":
      return "slider";
    case "drag":
      return "drag";
    case "order":
      return "order";
    case "spot":
      return "spot";
    case "sort":
      return "sort";
    case "blank":
      return "blank";
    case "bands":
      return "bands";
    case "code":
      return "code";
    case "bench":
    case "explorer":
    case "htmlexplorer":
    case "simulator":
    case "interactive":
      return "bench";
    case "build":
    case "buildstep":
      return "build";
    case "info":
    case "hero":
    case "reveal":
    case "picture":
    case "speccard":
    case "teaching":
    default:
      return "teaching";
  }
}

function cleanOptionalText(value: string | undefined): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Builds the `POST /functions/v1/question-help` JSON body.
 *
 * Progressive hint contract (`question-help/prompt.ts` + `HelpThread.swift`):
 * - In `"hint"` mode, `concept` carries the answer, so it is omitted on user asks 1–2
 *   (yielding `nudge` / `step`) and included from ask 3 onward to unlock `worked`.
 * - In `"explain"` mode, `concept` is always included when provided.
 * - Drops empty/whitespace-only turns and trims history to the tail 8 turns.
 */
export function buildQuestionHelpBody(input: {
  mode: TutorMode;
  messages: TutorMessage[];
  context: AskOhmieContext;
}): QuestionHelpRequestBody {
  const { mode, messages, context } = input;

  const nonEmptyMessages: TutorMessage[] = messages
    .filter((turn) => turn && (turn.role === "user" || turn.role === "assistant"))
    .map((turn) => ({ role: turn.role, content: turn.content.trim() }))
    .filter((turn) => turn.content.length > 0);

  const userTurns = nonEmptyMessages.filter((turn) => turn.role === "user").length;
  const tailMessages = nonEmptyMessages.slice(-MAX_HISTORY_TURNS);

  const body: QuestionHelpRequestBody = {
    mode,
    messages: tailMessages,
  };

  if (
    typeof context.lessonID === "number" &&
    Number.isInteger(context.lessonID) &&
    context.lessonID >= 0
  ) {
    body.lessonID = context.lessonID;
  }

  const lessonTitle = cleanOptionalText(context.lessonTitle);
  if (lessonTitle) body.lessonTitle = lessonTitle;

  const courseTitle = cleanOptionalText(context.courseTitle);
  if (courseTitle) body.courseTitle = courseTitle;

  const question = cleanOptionalText(context.question);
  if (question) body.question = question;

  if (Array.isArray(context.options)) {
    const cleanedOptions = context.options
      .map((opt) => (typeof opt === "string" ? opt.trim() : ""))
      .filter((opt) => opt.length > 0)
      .slice(0, 8);
    if (cleanedOptions.length > 0) {
      body.options = cleanedOptions;
    }
  }

  if (context.pageKind) {
    body.pageKind = context.pageKind;
  }

  const authoredHint = cleanOptionalText(context.authoredHint);
  if (authoredHint) body.authoredHint = authoredHint;

  const concept = cleanOptionalText(context.concept);
  const allowConcept = mode === "explain" || (mode === "hint" && userTurns >= STUCK_FROM_ASK);
  if (concept && allowConcept) {
    body.concept = concept;
  }

  if (mode === "glossary") {
    const term = cleanOptionalText(context.term);
    if (term) body.term = term;
    const definition = cleanOptionalText(context.definition);
    if (definition) body.definition = definition;
    const example = cleanOptionalText(context.example);
    if (example) body.example = example;
  }

  return body;
}

function parseStage(value: unknown): "nudge" | "step" | "worked" | null {
  if (value === "nudge" || value === "step" || value === "worked") return value;
  return null;
}

function optionalNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

async function parseJsonSafe(response: Response): Promise<Record<string, unknown>> {
  try {
    const parsed = await response.json();
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Non-JSON error body from gateway/proxy.
  }
  return {};
}

export async function askOhmie(input: AskOhmieInput): Promise<AskOhmieResult> {
  // 1. 13+ COPPA gate (D-1616) MUST run before any network call.
  if (input.coppaStatus === "unknown") {
    return {
      ok: false,
      code: "coppa_required",
      message: "Please confirm you are 13 or older to use Ask Ohmie AI.",
    };
  }
  if (input.coppaStatus === "under_13") {
    return {
      ok: false,
      code: "coppa_blocked",
      message: "Ask Ohmie AI chat is disabled for learners under 13.",
    };
  }

  // 2. Require a signed-in Supabase access token.
  const token = input.accessToken?.trim() ?? "";
  if (!token) {
    return {
      ok: false,
      code: "unauthorized",
      message: "Sign in to ask Ohmie for help.",
    };
  }

  const baseUrl = (
    input.supabaseUrl ??
    process.env.NEXT_PUBLIC_SUPABASE_URL ??
    DEFAULT_SUPABASE_URL
  ).replace(/\/+$/, "");
  const anonKey = input.supabaseAnonKey ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  const fetchFn = input.fetchImpl ?? globalThis.fetch;

  const body = buildQuestionHelpBody({
    mode: input.mode,
    messages: input.messages,
    context: input.context,
  });

  let response: Response;
  try {
    response = await fetchFn(`${baseUrl}/functions/v1/question-help`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: anonKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  } catch {
    return {
      ok: false,
      code: "network",
      message: "Could not reach Ask Ohmie right now. Check your connection and try again.",
    };
  }

  const payload = await parseJsonSafe(response);

  if (response.ok) {
    const reply = typeof payload.reply === "string" ? payload.reply.trim() : "";
    if (!reply) {
      return {
        ok: false,
        code: "server",
        message: "Ask Ohmie returned an empty response. Please try again.",
      };
    }

    return {
      ok: true,
      reply,
      remainingToday: optionalNumber(payload.remainingToday) ?? 0,
      dailyLimit: optionalNumber(payload.dailyLimit) ?? DEFAULT_DAILY_LIMIT,
      threadLimit: optionalNumber(payload.threadLimit) ?? DEFAULT_THREAD_LIMIT,
      variant: typeof payload.variant === "string" ? payload.variant : "basic",
      stage: parseStage(payload.stage),
    };
  }

  if (response.status === 401) {
    return {
      ok: false,
      code: "unauthorized",
      message: "Sign in to ask Ohmie for help.",
    };
  }

  if (response.status === 403 && payload.code === "pro_required") {
    return {
      ok: false,
      code: "pro_required",
      message: "Ohmie Pro is required to use Ask Ohmie AI.",
    };
  }

  if (response.status === 429) {
    const reason = typeof payload.error === "string" ? payload.error : "";
    const remainingToday = optionalNumber(payload.remainingToday);
    const dailyLimit = optionalNumber(payload.dailyLimit);
    const threadLimit = optionalNumber(payload.threadLimit);

    if (reason === "thread_limit") {
      return {
        ok: false,
        code: "thread_limit",
        message:
          "You've reached the follow-up limit for this question. Start a fresh chat if you still need help.",
        ...(threadLimit !== undefined ? { threadLimit } : {}),
      };
    }

    if (reason === "too_fast") {
      return {
        ok: false,
        code: "too_fast",
        message: "Give Ohmie a moment before sending another message.",
        ...(remainingToday !== undefined ? { remainingToday } : {}),
        ...(dailyLimit !== undefined ? { dailyLimit } : {}),
      };
    }

    return {
      ok: false,
      code: "daily_limit",
      message: "You've reached your daily Ask Ohmie limit. Come back tomorrow for more questions.",
      remainingToday: remainingToday ?? 0,
      ...(dailyLimit !== undefined ? { dailyLimit } : {}),
    };
  }

  const remainingToday = optionalNumber(payload.remainingToday);
  const dailyLimit = optionalNumber(payload.dailyLimit);

  return {
    ok: false,
    code: "server",
    message:
      response.status === 502
        ? "Ask Ohmie is temporarily unavailable. Please try again in a moment."
        : "Something went wrong reaching Ask Ohmie. Please try again.",
    ...(remainingToday !== undefined ? { remainingToday } : {}),
    ...(dailyLimit !== undefined ? { dailyLimit } : {}),
  };
}
