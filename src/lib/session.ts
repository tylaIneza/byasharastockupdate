import "server-only";
import { auth } from "@/lib/auth";

export class UnauthorizedError extends Error {
  status = 401;
  constructor(message = "You must be signed in to perform this action.") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export async function requireUser() {
  const session = await auth();
  if (!session?.user) throw new UnauthorizedError();
  return session.user;
}
