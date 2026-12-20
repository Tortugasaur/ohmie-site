import { redirect } from "next/navigation";

export default async function LegacyLessonRedirectPage({
  params,
}: {
  params: Promise<{ lessonId: string }>;
}) {
  const { lessonId } = await params;
  redirect(`/learn/${encodeURIComponent(lessonId)}`);
}
