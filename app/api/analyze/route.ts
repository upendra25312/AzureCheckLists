import { AzureKeyCredential, DocumentAnalysisClient } from "@azure/ai-form-recognizer";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

function buildSummary(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "No readable text was extracted from the file.";
  if (clean.length <= 600) return clean;

  const sentences = clean.split(/(?<=[.!?])\s+/);
  let summary = "";
  for (const sentence of sentences) {
    if ((summary + " " + sentence).trim().length > 600) break;
    summary = (summary + " " + sentence).trim();
  }

  return summary || clean.slice(0, 600);
}

export async function POST(request: Request) {
  const endpoint = process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT;
  const key = process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY;

  if (!endpoint || !key) {
    return NextResponse.json(
      { error: "Document Intelligence environment variables are not configured." },
      { status: 500 },
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Please upload a file." }, { status: 400 });
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const client = new DocumentAnalysisClient(endpoint, new AzureKeyCredential(key));

    const poller = await client.beginAnalyzeDocument("prebuilt-read", bytes);

    const result = await poller.pollUntilDone();
    const extractedText = (result as { content?: string } | undefined)?.content ?? "";

    return NextResponse.json({
      summary: buildSummary(extractedText),
      extractedTextLength: extractedText.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected analysis error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
