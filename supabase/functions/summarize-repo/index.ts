import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { handle } from "../_shared/handlers/summarize-repo.ts";

// The site itself runs this handler on Vercel (api/). Kept so the same code can still be deployed to Supabase.
serve((req) => handle(req, (name) => Deno.env.get(name)));
