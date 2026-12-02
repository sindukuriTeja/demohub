/**
 * lib/cloudinary.ts
 * Thin wrapper around the Cloudinary Signed Upload API.
 * Uses only Node's built-in `crypto` and `fetch` — no SDK needed.
 *
 * Required env vars:
 *   CLOUDINARY_CLOUD_NAME   e.g. "mycloud"
 *   CLOUDINARY_API_KEY      e.g. "123456789012345"
 *   CLOUDINARY_API_SECRET   e.g. "abcdefg_hijklmn"
 */

import { createHash } from "crypto";

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var: ${name}`);
  return v;
}

/**
 * Build a Cloudinary signed-upload signature.
 *
 * Rules (from Cloudinary docs):
 *  1. Collect all parameters EXCEPT file, api_key, resource_type, cloud_name.
 *  2. Sort them alphabetically and join as "key=value&key=value".
 *  3. Append the api_secret directly (no separator).
 *  4. SHA-1 hash the whole string.
 */
function makeSignature(params: Record<string, string>, apiSecret: string): string {
  const toSign =
    Object.keys(params)
      .sort()
      .map((k) => `${k}=${params[k]}`)
      .join("&") + apiSecret;

  return createHash("sha1").update(toSign).digest("hex");
}

/**
 * Upload a Buffer or Blob to Cloudinary.
 * Returns the secure HTTPS URL of the uploaded asset.
 *
 * @param data         Buffer or Blob to upload
 * @param folder       Cloudinary folder path, e.g. "demohub/uploads/demoId"
 * @param filename     File name WITH extension, e.g. "step-xyz.png"
 * @param resourceType "image" | "video" | "raw" | "auto"
 */
export async function uploadToCloudinary(
  data: Buffer | Blob,
  folder: string,
  filename: string,
  resourceType: "image" | "video" | "raw" | "auto" = "auto"
): Promise<string> {
  const cloudName = required("CLOUDINARY_CLOUD_NAME");
  const apiKey    = required("CLOUDINARY_API_KEY");
  const apiSecret = required("CLOUDINARY_API_SECRET");

  // public_id = filename without extension (Cloudinary appends the format itself)
  const publicId = filename.replace(/\.[^.]+$/, "");

  const timestamp = Math.floor(Date.now() / 1000).toString();

  // Parameters that go into the signature (must NOT include file / api_key /
  // resource_type / cloud_name)
  const signParams: Record<string, string> = {
    folder,
    public_id: publicId,
    timestamp,
  };

  const signature = makeSignature(signParams, apiSecret);

  const form = new FormData();
  // Wrap Buffer in a Blob so FormData serialises it correctly
  const blob = data instanceof Buffer ? new Blob([new Uint8Array(data)]) : data;
  form.append("file", blob, filename);
  form.append("api_key", apiKey);
  form.append("timestamp", timestamp);
  form.append("signature", signature);
  form.append("folder", folder);
  form.append("public_id", publicId);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`,
    { method: "POST", body: form }
  );

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Cloudinary upload failed (${res.status}): ${err}`);
  }

  const json = await res.json();
  return json.secure_url as string;
}

/**
 * Convenience: upload from an ArrayBuffer (e.g. from req.arrayBuffer())
 */
export async function uploadBufferToCloudinary(
  buf: ArrayBuffer,
  folder: string,
  filename: string,
  resourceType: "image" | "video" | "raw" | "auto" = "auto"
): Promise<string> {
  return uploadToCloudinary(Buffer.from(buf), folder, filename, resourceType);
}
