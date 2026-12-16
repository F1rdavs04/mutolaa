import { env } from "cloudflare:workers";
import { myProfile, editProfile } from "../../../lib/profile-api.mjs";

export const dynamic = "force-dynamic";
export function GET(request: Request) { return myProfile(request, env); }
export function PUT(request: Request) { return editProfile(request, env); }
