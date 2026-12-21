import { redirect } from "next/navigation";

/** No landing or login page: open straight into the app. */
export default function Home() {
  redirect("/dashboard");
}
