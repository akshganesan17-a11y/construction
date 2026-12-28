import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./db";
import { sessionUser } from "./auth";

export const COOKIE = "session";
export const current = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value; // read first: marks the page as per-request
  return sessionUser(await db(), token);
});
export async function requireUser() {
  const u = await current();
  if (!u) redirect("/login");
  return u;
}
/** For every page a supervisor must not see. */
export async function requireOffice() {
  const u = await requireUser();
  if (u.role === "supervisor") redirect("/my");
  return u;
}
