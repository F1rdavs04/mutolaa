import { env } from "cloudflare:workers";
import { listLearners, editProfile } from "../../../../lib/profile-api.mjs";

export const dynamic = "force-dynamic";
export function GET(request: Request) { return listLearners(request, env); }
export function PATCH(request: Request) { return editProfile(request, env, true); }
