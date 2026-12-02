import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { uploadToCloudinary } from "@/lib/cloudinary";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const formData = await req.formData();
    const demoId = formData.get("demoId") as string;
    const file   = formData.get("file") as File | null;

    if (!demoId) return NextResponse.json({ error: "demoId required" }, { status: 400 });
    if (!file)   return NextResponse.json({ error: "file required" }, { status: 400 });
    if (file.size > 5 * 1024 * 1024)
      return NextResponse.json({ error: "Max 5 MB" }, { status: 400 });

    const allowed = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (!allowed.includes(file.type))
      return NextResponse.json({ error: "JPEG/PNG/WebP only" }, { status: 400 });

    const ext      = file.type.includes("png") ? "png" : file.type.includes("webp") ? "webp" : "jpg";
    const filename = `avatar_${Date.now()}.${ext}`;
    const buf      = Buffer.from(await file.arrayBuffer());

    const imageUrl = await uploadToCloudinary(buf, `demohub/avatars/${demoId}`, filename, "image");

    return NextResponse.json({ imageUrl });
  } catch (err: any) {
    console.error("avatar/upload:", err);
    return NextResponse.json({ error: err?.message ?? "Internal error" }, { status: 500 });
  }
}
