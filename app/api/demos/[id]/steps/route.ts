import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { z } from "zod";

export const dynamic = "force-dynamic";

const stepSchema = z.object({
  order: z.number(),
  title: z.string().optional(),
  description: z.string().optional(),
  snapshot: z.string().optional(), // JSON string
  hotspots: z.string(), // JSON array string
  videoUrl: z.string().optional(),
  duration: z.number().optional(),
  // New Supademo-style recorder / editor fields
  type: z.string().optional(),
  pageUrl: z.string().optional(),
  pageTitle: z.string().optional(),
  clickX: z.number().optional(),
  clickY: z.number().optional(),
  elementJson: z.string().optional(),
  callout: z.string().optional(),
  hotspot: z.string().optional(),
  blurs: z.string().optional(),
  annotations: z.string().optional(),
  crop: z.string().optional(),
  background: z.string().optional(),
  aiStatus: z.string().optional(),
  screenshotUrl: z.string().optional(),
  // Voice & avatar
  voiceScript: z.string().optional().nullable(),
  voiceAudioUrl: z.string().optional().nullable(),
  voiceStatus: z.string().optional(),
  avatarVideoUrl: z.string().optional().nullable(),
  avatarStatus: z.string().optional(),
  avatarImageUrl: z.string().optional().nullable(),
  avatarTalkId: z.string().optional().nullable(),
});

// POST /api/demos/[id]/steps — add/update a step
export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const demo = await prisma.demo.findFirst({
    where: { id: params.id, workspace: { ownerId: session.user.id } },
  });
  if (!demo) {
    return NextResponse.json({ error: "Demo not found" }, { status: 404 });
  }

  try {
    const body = stepSchema.parse(await req.json());

    // Find existing step at this order position to avoid duplicates
    const existing = await prisma.demoStep.findFirst({
      where: { demoId: params.id, order: body.order },
    });

    let step;
    if (existing) {
      step = await prisma.demoStep.update({
        where: { id: existing.id },
        data: {
          title: body.title,
          description: body.description,
          snapshot: body.snapshot,
          hotspots: body.hotspots,
          videoUrl: body.videoUrl,
          duration: body.duration,
          type: body.type,
          pageUrl: body.pageUrl,
          pageTitle: body.pageTitle,
          clickX: body.clickX,
          clickY: body.clickY,
          elementJson: body.elementJson,
          callout: body.callout,
          hotspot: body.hotspot,
          blurs: body.blurs,
          annotations: body.annotations,
          crop: body.crop,
          background: body.background,
          aiStatus: body.aiStatus,
          screenshotUrl: body.screenshotUrl,
          voiceScript: body.voiceScript,
          voiceAudioUrl: body.voiceAudioUrl,
          voiceStatus: body.voiceStatus,
          avatarVideoUrl: body.avatarVideoUrl,
          avatarStatus: body.avatarStatus,
          avatarImageUrl: body.avatarImageUrl,
          avatarTalkId: body.avatarTalkId,
        },
      });
    } else {
      step = await prisma.demoStep.create({
        data: {
          demoId: params.id,
          order: body.order,
          title: body.title,
          description: body.description,
          snapshot: body.snapshot,
          hotspots: body.hotspots,
          videoUrl: body.videoUrl,
          duration: body.duration,
          type: body.type,
          pageUrl: body.pageUrl,
          pageTitle: body.pageTitle,
          clickX: body.clickX,
          clickY: body.clickY,
          elementJson: body.elementJson,
          callout: body.callout,
          hotspot: body.hotspot,
          blurs: body.blurs,
          annotations: body.annotations,
          crop: body.crop,
          background: body.background,
          aiStatus: body.aiStatus,
          screenshotUrl: body.screenshotUrl,
          voiceScript: body.voiceScript,
          voiceAudioUrl: body.voiceAudioUrl,
          voiceStatus: body.voiceStatus,
          avatarVideoUrl: body.avatarVideoUrl,
          avatarStatus: body.avatarStatus,
          avatarImageUrl: body.avatarImageUrl,
          avatarTalkId: body.avatarTalkId,
        },
      });
    }
    return NextResponse.json(step);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.errors[0].message }, { status: 400 });
    }
    return NextResponse.json({ error: "Failed to add step" }, { status: 500 });
  }
}

// PUT /api/demos/[id]/steps — bulk save all steps (used by recorder)
export async function PUT(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const demo = await prisma.demo.findFirst({
    where: { id: params.id, workspace: { ownerId: session.user.id } },
  });
  if (!demo) {
    return NextResponse.json({ error: "Demo not found" }, { status: 404 });
  }

  try {
    const { steps } = await req.json();
    if (!Array.isArray(steps)) {
      return NextResponse.json({ error: "steps must be an array" }, { status: 400 });
    }

    // Upsert each step by its existing id so voice/avatar references are preserved.
    // Steps that arrive without an id (e.g. chapter cards created client-side)
    // are created fresh. Steps that no longer exist in the payload are deleted.
    const incomingIds = steps.filter((s: any) => s.id && !s.id.startsWith("dup-") && !s.id.startsWith("ch-")).map((s: any) => s.id);

    // Delete steps that were removed in the editor
    await prisma.demoStep.deleteMany({
      where: { demoId: params.id, id: { notIn: incomingIds.length > 0 ? incomingIds : ["__none__"] } },
    });

    // Upsert each step individually to preserve the id
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      const data = {
        demoId: params.id,
        order: s.order ?? i,
        title: s.title ?? null,
        description: s.description ?? null,
        snapshot: s.snapshot ?? null,
        hotspots: typeof s.hotspots === "string" ? s.hotspots : JSON.stringify(s.hotspots || []),
        videoUrl: s.videoUrl ?? null,
        duration: s.duration ?? null,
        type: s.type ?? "click",
        pageUrl: s.pageUrl ?? null,
        pageTitle: s.pageTitle ?? null,
        clickX: s.clickX ?? null,
        clickY: s.clickY ?? null,
        elementJson: s.elementJson ?? null,
        callout: s.callout ?? null,
        hotspot: s.hotspot ?? null,
        blurs: s.blurs ?? null,
        annotations: s.annotations ?? null,
        crop: s.crop ?? null,
        background: s.background ?? null,
        aiStatus: s.aiStatus ?? "pending",
        screenshotUrl: s.screenshotUrl ?? null,
        voiceScript: s.voiceScript ?? null,
        voiceAudioUrl: s.voiceAudioUrl ?? null,
        voiceStatus: s.voiceStatus ?? "none",
        avatarVideoUrl: s.avatarVideoUrl ?? null,
        avatarStatus: s.avatarStatus ?? "none",
        avatarImageUrl: s.avatarImageUrl ?? null,
        avatarTalkId: s.avatarTalkId ?? null,
      };

      if (s.id && !s.id.startsWith("dup-") && !s.id.startsWith("ch-")) {
        // Known persistent id — upsert
        await prisma.demoStep.upsert({
          where: { id: s.id },
          update: data,
          create: { id: s.id, ...data },
        });
      } else {
        // New step (chapter card or duplicated) — create with fresh id
        await prisma.demoStep.create({ data });
      }
    }

    return NextResponse.json({ count: steps.length });
  } catch (error: any) {
    console.error("PUT /steps error:", error);
    return NextResponse.json({ error: "Failed to save steps" }, { status: 500 });
  }
}
