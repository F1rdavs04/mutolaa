import { env } from "cloudflare:workers";
import { studyRecords } from "../../../lib/study-api.mjs";
export const dynamic = "force-dynamic";
export function GET(request: Request) { return studyRecords(request, env); }
export function PUT(request: Request) { return studyRecords(request, env); }
