import { describe, expect, it, vi } from "vitest";
import {
  askOhmie,
  buildQuestionHelpBody,
  mapStepTypeToPageKind,
  type AskOhmieContext,
  type TutorMessage,
} from "./askOhmie";

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const sampleContext: AskOhmieContext = {
  lessonID: 42,
  lessonTitle: "Ohm's Law",
  courseTitle: "Electronics",
  question: "What current flows through a 100 ohm resistor at 5V?",
  options: ["50 mA", "500 mA", "5 mA"],
  concept: "By Ohm's Law, I = V / R = 5V / 100 ohm = 0.05 A = 50 mA.",
  pageKind: "calculate",
  authoredHint: "Divide voltage by resistance.",
};

describe("mapStepTypeToPageKind", () => {
  it("maps quiz sub-kinds accurately", () => {
    expect(mapStepTypeToPageKind("quiz", "multipleChoice")).toBe("choice");
    expect(mapStepTypeToPageKind("quiz", "trueFalse")).toBe("true_false");
    expect(mapStepTypeToPageKind("quiz", "true_false")).toBe("true_false");
    expect(mapStepTypeToPageKind("quiz", "calculate")).toBe("calculate");
    expect(mapStepTypeToPageKind("quiz", "match")).toBe("match");
    expect(mapStepTypeToPageKind("quiz")).toBe("choice");
  });

  it("maps interactive puzzle and bench step types directly", () => {
    expect(mapStepTypeToPageKind("match")).toBe("match");
    expect(mapStepTypeToPageKind("slider")).toBe("slider");
    expect(mapStepTypeToPageKind("drag")).toBe("drag");
    expect(mapStepTypeToPageKind("order")).toBe("order");
    expect(mapStepTypeToPageKind("spot")).toBe("spot");
    expect(mapStepTypeToPageKind("sort")).toBe("sort");
    expect(mapStepTypeToPageKind("blank")).toBe("blank");
    expect(mapStepTypeToPageKind("bands")).toBe("bands");
    expect(mapStepTypeToPageKind("code")).toBe("code");
    expect(mapStepTypeToPageKind("bench")).toBe("bench");
    expect(mapStepTypeToPageKind("htmlExplorer")).toBe("bench");
    expect(mapStepTypeToPageKind("build")).toBe("build");
  });

  it("maps teaching and unknown step types to teaching", () => {
    expect(mapStepTypeToPageKind("info")).toBe("teaching");
    expect(mapStepTypeToPageKind("hero")).toBe("teaching");
    expect(mapStepTypeToPageKind("reveal")).toBe("teaching");
    expect(mapStepTypeToPageKind("picture")).toBe("teaching");
    expect(mapStepTypeToPageKind("specCard")).toBe("teaching");
    expect(mapStepTypeToPageKind("unknownCustomStep")).toBe("teaching");
  });
});

describe("buildQuestionHelpBody", () => {
  it("omits concept on asks 1 and 2 in hint mode, and includes it from ask 3 onward", () => {
    const ask1: TutorMessage[] = [{ role: "user", content: "I'm not sure where to start." }];
    const body1 = buildQuestionHelpBody({ mode: "hint", messages: ask1, context: sampleContext });
    expect("concept" in body1).toBe(false);

    const ask2: TutorMessage[] = [
      { role: "user", content: "I'm not sure where to start." },
      { role: "assistant", content: "Try relating voltage, current, and resistance." },
      { role: "user", content: "Still stuck — do I multiply or divide?" },
    ];
    const body2 = buildQuestionHelpBody({ mode: "hint", messages: ask2, context: sampleContext });
    expect("concept" in body2).toBe(false);

    const ask3: TutorMessage[] = [
      ...ask2,
      { role: "assistant", content: "Since V = I * R, rearrange for I." },
      { role: "user", content: "I'm still confused on the units." },
    ];
    const body3 = buildQuestionHelpBody({ mode: "hint", messages: ask3, context: sampleContext });
    expect(body3.concept).toBe(sampleContext.concept);
  });

  it("always includes concept in explain mode even on ask 1", () => {
    const body = buildQuestionHelpBody({
      mode: "explain",
      messages: [{ role: "user", content: "Explain Ohm's Law simply." }],
      context: sampleContext,
    });
    expect(body.concept).toBe(sampleContext.concept);
  });

  it("drops empty messages (without counting them as user asks) and trims to tail 8 turns", () => {
    const withEmpty: TutorMessage[] = [
      { role: "user", content: "   " },
      { role: "user", content: "First real ask" },
      { role: "assistant", content: "" },
      { role: "user", content: "Second real ask" },
    ];
    const bodyEmpty = buildQuestionHelpBody({
      mode: "hint",
      messages: withEmpty,
      context: sampleContext,
    });
    expect(bodyEmpty.messages).toEqual([
      { role: "user", content: "First real ask" },
      { role: "user", content: "Second real ask" },
    ]);
    // Only 2 non-empty user turns, so concept must remain omitted.
    expect("concept" in bodyEmpty).toBe(false);

    const twelveTurns: TutorMessage[] = Array.from({ length: 12 }, (_, idx) => ({
      role: idx % 2 === 0 ? "user" : "assistant",
      content: `Turn ${idx + 1}`,
    }));
    const bodyTrimmed = buildQuestionHelpBody({
      mode: "hint",
      messages: twelveTurns,
      context: sampleContext,
    });
    expect(bodyTrimmed.messages).toHaveLength(8);
    expect(bodyTrimmed.messages[0]?.content).toBe("Turn 5");
    expect(bodyTrimmed.messages[7]?.content).toBe("Turn 12");
    expect(bodyTrimmed.concept).toBe(sampleContext.concept);
  });

  it("forwards glossary fields when mode is glossary", () => {
    const body = buildQuestionHelpBody({
      mode: "glossary",
      messages: [{ role: "user", content: "Give me an everyday example." }],
      context: {
        term: "Voltage",
        definition: "Electrical potential difference between two points.",
        example: "Like water pressure pushing water through a pipe.",
      },
    });
    expect(body.term).toBe("Voltage");
    expect(body.definition).toBe("Electrical potential difference between two points.");
    expect(body.example).toBe("Like water pressure pushing water through a pipe.");
  });
});

describe("askOhmie", () => {
  it("enforces 13+ COPPA gate BEFORE any network call for unknown and under_13", async () => {
    const fetchMock = vi.fn<typeof fetch>();

    const unknownRes = await askOhmie({
      mode: "hint",
      messages: [{ role: "user", content: "Help?" }],
      context: sampleContext,
      accessToken: "jwt-token",
      coppaStatus: "unknown",
      fetchImpl: fetchMock,
    });
    expect(unknownRes).toEqual({
      ok: false,
      code: "coppa_required",
      message: "Please confirm you are 13 or older to use Ask Ohmie AI.",
    });

    const under13Res = await askOhmie({
      mode: "hint",
      messages: [{ role: "user", content: "Help?" }],
      context: sampleContext,
      accessToken: "jwt-token",
      coppaStatus: "under_13",
      fetchImpl: fetchMock,
    });
    expect(under13Res).toEqual({
      ok: false,
      code: "coppa_blocked",
      message: "Ask Ohmie AI chat is disabled for learners under 13.",
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns unauthorized without calling fetch when accessToken is missing", async () => {
    const fetchMock = vi.fn<typeof fetch>();

    const res = await askOhmie({
      mode: "hint",
      messages: [{ role: "user", content: "Help?" }],
      context: sampleContext,
      accessToken: null,
      coppaStatus: "confirmed_13_plus",
      fetchImpl: fetchMock,
    });

    expect(res).toEqual({
      ok: false,
      code: "unauthorized",
      message: "Sign in to ask Ohmie for help.",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("handles 200 happy path and sends Authorization, apikey, Content-Type, and progressive body", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      mockJsonResponse({
        reply: "Start by rearranging V = I * R to solve for I.",
        remainingToday: 39,
        dailyLimit: 40,
        threadLimit: 6,
        variant: "personal",
        stage: "nudge",
      }),
    );

    const res = await askOhmie({
      mode: "hint",
      messages: [{ role: "user", content: "How do I start?" }],
      context: sampleContext,
      accessToken: "my-jwt",
      coppaStatus: "confirmed_13_plus",
      supabaseUrl: "https://example.supabase.co/",
      supabaseAnonKey: "anon-key-123",
      fetchImpl: fetchMock,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://example.supabase.co/functions/v1/question-help");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({
      Authorization: "Bearer my-jwt",
      apikey: "anon-key-123",
      "Content-Type": "application/json",
    });
    const sentBody = JSON.parse(String(init?.body));
    expect(sentBody.mode).toBe("hint");
    expect("concept" in sentBody).toBe(false);
    expect(sentBody.pageKind).toBe("calculate");

    expect(res).toEqual({
      ok: true,
      reply: "Start by rearranging V = I * R to solve for I.",
      remainingToday: 39,
      dailyLimit: 40,
      threadLimit: 6,
      variant: "personal",
      stage: "nudge",
    });
  });

  it("maps 401 and 403 pro_required cleanly", async () => {
    const res401 = await askOhmie({
      mode: "explain",
      messages: [{ role: "user", content: "Why?" }],
      context: sampleContext,
      accessToken: "expired-jwt",
      coppaStatus: "confirmed_13_plus",
      fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(
        mockJsonResponse({ error: "Authentication required" }, 401),
      ),
    });
    expect(res401.ok).toBe(false);
    if (!res401.ok) expect(res401.code).toBe("unauthorized");

    const res403 = await askOhmie({
      mode: "explain",
      messages: [{ role: "user", content: "Why?" }],
      context: sampleContext,
      accessToken: "free-user-jwt",
      coppaStatus: "confirmed_13_plus",
      fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(
        mockJsonResponse({ error: "Ohmie Pro required", code: "pro_required" }, 403),
      ),
    });
    expect(res403.ok).toBe(false);
    if (!res403.ok) expect(res403.code).toBe("pro_required");
  });

  it("maps all three 429 rate limits (thread_limit, too_fast, daily_limit)", async () => {
    const threadRes = await askOhmie({
      mode: "hint",
      messages: [{ role: "user", content: "One more?" }],
      context: sampleContext,
      accessToken: "jwt",
      coppaStatus: "confirmed_13_plus",
      fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(
        mockJsonResponse({ error: "thread_limit", threadLimit: 6 }, 429),
      ),
    });
    expect(threadRes.ok).toBe(false);
    if (!threadRes.ok) {
      expect(threadRes.code).toBe("thread_limit");
      expect(threadRes.threadLimit).toBe(6);
    }

    const fastRes = await askOhmie({
      mode: "hint",
      messages: [{ role: "user", content: "Quick!" }],
      context: sampleContext,
      accessToken: "jwt",
      coppaStatus: "confirmed_13_plus",
      fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(
        mockJsonResponse({ error: "too_fast", remainingToday: 12, dailyLimit: 40 }, 429),
      ),
    });
    expect(fastRes.ok).toBe(false);
    if (!fastRes.ok) {
      expect(fastRes.code).toBe("too_fast");
      expect(fastRes.remainingToday).toBe(12);
      expect(fastRes.dailyLimit).toBe(40);
    }

    const dailyRes = await askOhmie({
      mode: "hint",
      messages: [{ role: "user", content: "Another!" }],
      context: sampleContext,
      accessToken: "jwt",
      coppaStatus: "confirmed_13_plus",
      fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(
        mockJsonResponse({ error: "daily_limit", remainingToday: 0, dailyLimit: 40 }, 429),
      ),
    });
    expect(dailyRes.ok).toBe(false);
    if (!dailyRes.ok) {
      expect(dailyRes.code).toBe("daily_limit");
      expect(dailyRes.remainingToday).toBe(0);
      expect(dailyRes.dailyLimit).toBe(40);
    }
  });

  it("maps 502 upstream errors and network exceptions cleanly", async () => {
    const res502 = await askOhmie({
      mode: "hint",
      messages: [{ role: "user", content: "Help?" }],
      context: sampleContext,
      accessToken: "jwt",
      coppaStatus: "confirmed_13_plus",
      fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(
        mockJsonResponse({ error: "upstream", remainingToday: 38, dailyLimit: 40 }, 502),
      ),
    });
    expect(res502.ok).toBe(false);
    if (!res502.ok) {
      expect(res502.code).toBe("server");
      expect(res502.remainingToday).toBe(38);
      expect(res502.dailyLimit).toBe(40);
    }

    const netRes = await askOhmie({
      mode: "hint",
      messages: [{ role: "user", content: "Help?" }],
      context: sampleContext,
      accessToken: "jwt",
      coppaStatus: "confirmed_13_plus",
      fetchImpl: vi.fn<typeof fetch>().mockRejectedValue(new TypeError("Failed to fetch")),
    });
    expect(netRes.ok).toBe(false);
    if (!netRes.ok) expect(netRes.code).toBe("network");
  });
});
