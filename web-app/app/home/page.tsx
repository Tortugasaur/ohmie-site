import { redirect } from "next/navigation";

// Home lives at "/" (Courses at "/courses"); old /home links and bookmarks land there.
export default function LegacyHomeRedirectPage() {
  redirect("/");
}
