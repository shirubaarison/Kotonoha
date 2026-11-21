import { NextResponse } from "next/server";
import { getCurrentUser, isUnauthorizedError } from "@/lib/auth";
import { transcribeAudio } from "@/lib/gemini";
import {
  creditLimitErrorResponse,
  isCreditLimitExceededError,
} from "@/lib/usage";

export async function POST(req: Request) {
  try {
    await getCurrentUser();
    const formData = await req.formData();
    const audio = formData.get("audio");
    const modeRaw = formData.get("mode");
    const mode = modeRaw === "smart" ? "smart" : "verbatim";

    if (!(audio instanceof File) || audio.size === 0) {
      return NextResponse.json(
        { error: "音声ファイルが空です。" },
        { status: 400 }
      );
    }

    // 15MB safety cap (~10+ min compressed speech)
    if (audio.size > 15 * 1024 * 1024) {
      return NextResponse.json(
        { error: "音声ファイルが大きすぎます（15MB以内）。" },
        { status: 400 }
      );
    }

    const arrayBuffer = await audio.arrayBuffer();
    const dataBase64 = Buffer.from(arrayBuffer).toString("base64");
    const mimeType = audio.type || "audio/webm";

    const text = await transcribeAudio({ dataBase64, mimeType, mode });
    return NextResponse.json({ text });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (isCreditLimitExceededError(err)) {
      return creditLimitErrorResponse(err);
    }
    const message =
      err instanceof Error ? err.message : "音声の文字起こしに失敗しました。";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
