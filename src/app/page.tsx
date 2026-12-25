import { redirect } from "next/navigation";
import { getAuthContext, getRoleHomePath } from "@/lib/auth/session";

export default async function HomePage() {
  const ctx = await getAuthContext();
  if (!ctx) {
    redirect("/login");
  }
  redirect(getRoleHomePath(ctx.user.role));
}
