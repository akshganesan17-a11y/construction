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
const home = (role: string) => (role === "supervisor" ? "/my" : "/books");
/** For actions that change something. */
export async function requireWriter() {
  const u = await requireUser();
  if (u.role === "auditor") redirect("/books");
  return u;
}
/** The few pages an auditor may open too. */
export async function requireReader() {
  const u = await requireUser();
  if (u.role === "supervisor") redirect("/my");
  return u;
}
/** For every page a supervisor or an auditor must not see. */
export async function requireOffice() {
  const u = await requireUser();
  if (u.role === "supervisor" || u.role === "auditor") redirect(home(u.role));
  return u;
}
