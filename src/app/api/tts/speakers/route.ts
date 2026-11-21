import { NextResponse } from "next/server";
import { GEMINI_VOICES } from "@/lib/gemini";

export async function GET() {
  return NextResponse.json({
    available: true,
    speakers: GEMINI_VOICES,
  });
}
