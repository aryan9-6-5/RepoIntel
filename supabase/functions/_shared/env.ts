/** Reads a setting or secret. Deno and Node keep them in different places, so the host passes this in. */
export type Env = (name: string) => string | undefined;

export function allowedOrigins(env: Env): string[] {
  return (env("ALLOWED_ORIGINS") ?? "http://localhost:8080,http://localhost:5173").split(",").map((s) => s.trim());
}
