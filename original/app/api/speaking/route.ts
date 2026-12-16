import { env } from "cloudflare:workers";
import { speakingAudio } from "../../../lib/speaking-api.mjs";

export const dynamic = "force-dynamic";
export function GET(request: Request) { return speakingAudio(request, env); }
export function PUT(request: Request) { return speakingAudio(request, env); }
export function DELETE(request: Request) { return speakingAudio(request, env); }
