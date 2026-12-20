// TypeScript definitions matching Ohmie's Phase 0 curriculum JSON export (`schemaVersion: 1`).
// Covers manifest, asset manifest, courses, lessons, all Wave 1 step types, FormulaPayload,
// GraphStillPayload (all 14 mark kinds), and D-1874 playability helpers.

// Shown on every lesson, course and lab the readiness source (lib/readiness/webReadiness.ts) does not open.
export const IOS_ONLY_BADGE_LABEL = "Coming soon" as const;

export const WAVE1_STEP_TYPES = [
  "quiz",
  "reveal",
  "hero",
  "code",
  "blank",
  "order",
  "sort",
  "slider",
  "info",
  "picture",
  "spot",
  "drag",
  "specCard",
] as const;

export type Wave1StepType = (typeof WAVE1_STEP_TYPES)[number];

export type RenderTier = "declarative" | "reusableEngine" | "lottie" | "bespokeSwiftUI" | string;

export interface CoverageTotals {
  bespokeSwiftUISteps: number;
  declarativeSteps: number;
  htmlExplorerSteps: number;
  lessons: number;
  lottieSteps: number;
  reusableEngineSteps: number;
  sections: number;
  steps: number;
  wave1ReadyLessons: number;
  wave2ReadyLessons: number;
}

export interface ChapterSummary {
  id: string;
  name: string;
  blurb: string;
  tintHex: string;
  tintDarkHex: string;
  topicIDs: string[];
}

export interface SectionSummary {
  id: string;
  name: string;
  blurb: string;
  objective?: string;
  chapterID?: string;
  chapterName?: string;
  subjectID: string;
  position: number;
  lessonIDs: number[];
  lessonTitles: string[];
  coverage: CoverageTotals;
}

export interface SubjectSummary {
  id: string;
  name: string;
  blurb: string;
  icon: string;
  tintHex?: string;
  tintDarkHex?: string;
  visibleInCatalog?: boolean;
  comingSoon: boolean;
  chapters: ChapterSummary[];
  sections: SectionSummary[];
  coverage: CoverageTotals;
}

export interface CountEntry {
  kind?: string;
  name?: string;
  count: number;
  [key: string]: unknown;
}

export interface CurriculumManifest {
  schemaVersion: number;
  version?: string;
  prereqs: [string, string][];
  subjects: SubjectSummary[];
  totals: CoverageTotals;
  topBespokeKinds?: CountEntry[];
  topReusableEngines?: CountEntry[];
  topSchematics?: CountEntry[];
}

export interface AssetsManifest {
  schemaVersion: number;
  version?: string;
  htmlExplorers: string[];
  images: string[];
  lottieClips: string[];
  schematics: string[];
}

// ---------- Formula & GraphStill payloads ----------

export interface FormulaPayload {
  latex: string;
  spoken: string;
}

export interface GraphPoint {
  x: number;
  y: number;
}

export type GraphMark =
  | { kind: "segment"; point: GraphPoint; point2: GraphPoint; colorHex: string; width?: number; dash?: number[] }
  | { kind: "dot"; point: GraphPoint; colorHex: string; radius?: number }
  | { kind: "region"; points: GraphPoint[]; colorHex: string; strokeHex?: string }
  | { kind: "curve"; polylines: GraphPoint[][]; colorHex: string; width?: number }
  | { kind: "pillLabel"; point: GraphPoint; text: string; colorHex: string; offsetX?: number; offsetY?: number }
  | { kind: "point"; point: GraphPoint; colorHex: string; radius?: number }
  | { kind: "label"; point: GraphPoint; text: string; colorHex: string; offsetX?: number; offsetY?: number }
  | { kind: "bracket"; point: GraphPoint; point2: GraphPoint; text?: string; colorHex: string }
  | { kind: "path"; polylines: GraphPoint[][]; colorHex: string; width?: number }
  | { kind: "hole"; point: GraphPoint; colorHex: string; radius?: number }
  | { kind: "arrow"; point: GraphPoint; point2: GraphPoint; colorHex: string; width?: number }
  | { kind: "area"; polylines: GraphPoint[][]; colorHex: string }
  | { kind: "line"; point: GraphPoint; slope: number; colorHex: string; width?: number }
  | { kind: "ring"; point: GraphPoint; colorHex: string; radius?: number; width?: number };

export type GraphMarkKind = GraphMark["kind"];

export interface GraphStillPayload {
  accessibilityLabel?: string;
  marks: GraphMark[];
  maxHeight?: number;
  screenAspect?: number;
  showsGrid?: boolean;
  showsNumbers?: boolean;
  showsX?: boolean;
  showsY?: boolean;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  xTicks?: number[];
  yTicks?: number[];
  xTickLabels?: string[];
  yTickLabels?: string[];
}

// ---------- Step sub-payloads ----------

export interface QuizPair {
  left: string;
  right: string;
}

export interface QuizPayload {
  kind: "multipleChoice" | "trueFalse" | "calculate" | string;
  options: string[];
  correctIndex: number;
  cardGrid?: boolean;
  optionFeedback?: Record<string, string>;
  pairs?: QuizPair[];
  verbatimOptions?: string[];
  formula?: FormulaPayload;
  optionFormulas?: FormulaPayload[];
  optionSchematics?: string[];
  graph?: GraphStillPayload;
  graphOptions?: GraphStillPayload[];
}

export interface CodeWaveSignal {
  bus?: boolean;
  name: string;
  values: (string | number)[];
}

export interface CodePayload {
  language: string;
  mode: "run" | "fill" | "choose" | "type" | string;
  code: string[];
  output: string[];
  consoleName?: string;
  fileName?: string;
  answer?: string;
  answers?: string[];
  chips?: string[];
  keys?: string[];
  options?: string[];
  correctIndex?: number;
  pane?: string;
  tab?: string;
  wave?: CodeWaveSignal[];
}

export interface BlankPayload {
  options: string[];
  correctIndex: number;
}

export interface OrderPayload {
  steps: string[];
}

export interface SortItem {
  label: string;
  belongsToA: boolean;
}

export interface SortPayload {
  bucketA: string;
  bucketB: string;
  items: SortItem[];
}

export interface SliderPayload {
  kind: string;
  min: number;
  max: number;
  startValue: number;
  goalIntervals: [number, number][];
  goalText: string;
  inputFormat?: string;
}

export interface SpotHotspot {
  x: number;
  y: number;
  isError: boolean;
}

export interface SpotPayload {
  hotspots: SpotHotspot[];
}

export interface DragChip {
  label: string;
  slotID: string;
}

export interface DragSlot {
  id: string;
  hint?: string;
  x: number;
  y: number;
}

export interface DragPayload {
  chips: DragChip[];
  slots: DragSlot[];
}

export interface SpecCardItem {
  icon?: string;
  label: string;
  value: string;
}

// ---------- LessonStep discriminated union ----------

export interface BaseLessonStep {
  index: number;
  isInteractive: boolean;
  renderTier: RenderTier;
  wave1Supported: boolean;
  engineFamily?: string;
  prompt?: string;
  explanation?: string;
  schematic?: string;
  lottieClip?: string;
  artID?: string;
  artDescription?: string;
  formula?: FormulaPayload;
  graphStill?: GraphStillPayload;
}

export interface QuizLessonStep extends BaseLessonStep {
  stepType: "quiz";
  quiz: QuizPayload;
}

export interface RevealLessonStep extends BaseLessonStep {
  stepType: "reveal";
  title?: string;
  stages: string[];
}

export interface HeroLessonStep extends BaseLessonStep {
  stepType: "hero";
  text: string;
}

export interface CodeLessonStep extends BaseLessonStep {
  stepType: "code";
  code: CodePayload;
}

export interface BlankLessonStep extends BaseLessonStep {
  stepType: "blank";
  blank: BlankPayload;
}

export interface OrderLessonStep extends BaseLessonStep {
  stepType: "order";
  order: OrderPayload;
}

export interface SortLessonStep extends BaseLessonStep {
  stepType: "sort";
  sort: SortPayload;
}

export interface SliderLessonStep extends BaseLessonStep {
  stepType: "slider";
  slider: SliderPayload;
}

export interface InfoLessonStep extends BaseLessonStep {
  stepType: "info";
  title?: string;
  text: string;
}

export interface PictureLessonStep extends BaseLessonStep {
  stepType: "picture";
  title?: string;
  text?: string;
  image: string;
}

export interface SpotLessonStep extends BaseLessonStep {
  stepType: "spot";
  spot: SpotPayload;
}

export interface DragLessonStep extends BaseLessonStep {
  stepType: "drag";
  drag: DragPayload;
}

export interface SpecCardLessonStep extends BaseLessonStep {
  stepType: "specCard";
  title?: string;
  text?: string;
  image?: string;
  specs: SpecCardItem[];
}

export interface BandsLessonStep extends BaseLessonStep {
  stepType: "bands";
  [key: string]: unknown;
}

export interface MatchLessonStep extends BaseLessonStep {
  stepType: "match";
  pairs?: QuizPair[];
  [key: string]: unknown;
}

export interface UnsupportedLessonStep extends BaseLessonStep {
  stepType: Exclude<
    string,
    Wave1StepType | "bands" | "match"
  >;
  title?: string;
  text?: string;
  helpLessonID?: number;
  [key: string]: unknown;
}

export type LessonStep =
  | QuizLessonStep
  | RevealLessonStep
  | HeroLessonStep
  | CodeLessonStep
  | BlankLessonStep
  | OrderLessonStep
  | SortLessonStep
  | SliderLessonStep
  | InfoLessonStep
  | PictureLessonStep
  | SpotLessonStep
  | DragLessonStep
  | SpecCardLessonStep
  | BandsLessonStep
  | MatchLessonStep
  | UnsupportedLessonStep;

export interface Lesson {
  id: number;
  title: string;
  icon: string;
  chrome: string;
  position: number;
  sectionID: string;
  subjectID: string;
  lottieClips: string[];
  steps: LessonStep[];
  wave1Ready: boolean;
  wave2Ready: boolean;
}

export interface CourseFile {
  schemaVersion: number;
  version?: string;
  subjectID: string;
  subjectName: string;
  lessons: Lesson[];
}

// ---------- D-1874 Wave 1 playability helpers ----------

export type LessonPlayableStatus =
  | { playable: true; status: "playable"; label: null }
  | { playable: false; status: "ios_only"; label: typeof IOS_ONLY_BADGE_LABEL };

export function isWave1ReadyLesson(lesson: Pick<Lesson, "wave1Ready">): boolean {
  return lesson.wave1Ready === true;
}

export function getPlayableStatus(
  lesson: Pick<Lesson, "wave1Ready"> & { playable?: boolean },
): LessonPlayableStatus {
  const isPlayable =
    lesson.playable !== undefined ? lesson.playable : isWave1ReadyLesson(lesson);
  if (isPlayable) {
    return { playable: true, status: "playable", label: null };
  }
  return {
    playable: false,
    status: "ios_only",
    label: IOS_ONLY_BADGE_LABEL,
  };
}
