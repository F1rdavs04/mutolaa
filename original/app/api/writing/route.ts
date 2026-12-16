import { env } from "cloudflare:workers";
import { getWriting, putWriting, nextEdition } from "../../../lib/writing-api.mjs";

export const dynamic = "force-dynamic";
export function GET(request: Request) { return getWriting(request, env); }
export function PUT(request: Request) { return putWriting(request, env); }
export function POST(request: Request) { return nextEdition(request, env); }
