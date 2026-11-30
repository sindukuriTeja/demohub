import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const userId = session.user.id;

    const step = await prisma.demoStep.findFirst({
      where: { id: params.id },
      include: { demo: { include: { workspace: true } } },
    });
    if (!step || step.demo.workspace.ownerId !== userId)
      return NextResponse.json({ error: "Not found" }, { status: 404 });

    const { mode } = await req.json().catch(() => ({}));
    const elInfo = step.elementJson ? JSON.parse(step.elementJson) : null;
    const existingCallout = step.callout ? JSON.parse(step.callout) : null;
    const existingCaption = existingCallout?.text || "";
    let caption = "", title = "";

    if (process.env.GROQ_API_KEY) {
      try {
        const { default: OpenAI } = await import("openai");
        const client = new OpenAI({
          apiKey: process.env.GROQ_API_KEY,
          baseURL: process.env.OPENAI_BASE_URL || "https://api.groq.com/openai/v1",
        });
        let prompt = mode === "Make friendlier"
          ? `Rewrite friendlier (max 18 words): "${existingCaption}". Return JSON: {"caption":"...","title":"..."}`
          : mode === "Make shorter"
          ? `Shorten to max 10 words: "${existingCaption}". Return JSON: {"caption":"...","title":"..."}`
          : mode?.startsWith("Translate")
          ? `Translate to ${mode.replace("Translate to ","")} : "${existingCaption}". Return JSON: {"caption":"...","title":"..."}`
          : `Write a short onboarding caption (max 18 words, imperative voice) for: ${
              elInfo ? `Element: ${elInfo.tag} "${elInfo.text||elInfo.ariaLabel||""}", Page: "${elInfo.pageTitle}"` : `Step: "${step.title}"`
            }. Return JSON: {"caption":"...","title":"..."}`;

        const r = await client.chat.completions.create({
          model: process.env.AI_MODEL || "llama-3.3-70b-versatile",
          max_tokens: 150,
          messages: [
            { role: "system", content: 'Reply with strict JSON only: {"caption":"...","title":"..."}.' },
            { role: "user", content: prompt },
          ],
        });
        const txt = r.choices[0]?.message?.content || "";
        const m = txt.match(/\{[\s\S]*\}/);
        if (m) { const p = JSON.parse(m[0]); caption = p.caption||""; title = p.title||""; }
      } catch {}
    }

    if (!caption) {
      const name = elInfo?.text || elInfo?.ariaLabel || elInfo?.placeholder || elInfo?.tag || "";
      caption = elInfo?.tag === "input" ? `Type in '${name}' to enter your information.` : name ? `Click '${name}' to continue.` : existingCaption || "Click to continue.";
      title = name ? `Click ${name.slice(0,30)}` : step.title || "Step";
    }

    if (caption) {
      await prisma.demoStep.update({
        where: { id: params.id },
        data: { callout: JSON.stringify({ ...(existingCallout||{}), text: caption }), title: title||undefined, aiStatus: "done" },
      });
    }

    return NextResponse.json({ caption, title });
  } catch (err: any) {
    console.error("steps/analyze:", err);
    return NextResponse.json({ error: err?.message ?? "Internal error" }, { status: 500 });
  }
}
