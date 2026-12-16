import { env } from "cloudflare:workers";
import { profileAsset } from "../../../lib/profile-assets.mjs";
export const dynamic = "force-dynamic";
export function GET(request: Request) { return profileAsset(request, env); }
export function PUT(request: Request) { return profileAsset(request, env); }
