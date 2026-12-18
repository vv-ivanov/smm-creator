import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createDatabase, documents } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../../utils/tenant";
import { audit } from "../../../../utils/audit";
import { badRequest, requestId } from "../../../../utils/http";

const types: Record<string, string> = { pdf: "application/pdf", txt: "text/plain", md: "text/markdown" };

export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  const tenant = await requireTenant(event, organizationId, ["owner", "admin"]);
  const form = await readMultipartFormData(event);
  const file = form?.find((part) => part.name === "file" && part.filename);
  if (!file?.data || !file.filename) throw badRequest("File is required");
  if (file.data.length === 0) throw badRequest("Empty files are not allowed");
  if (file.data.length > 10 * 1024 * 1024) throw createError({ statusCode: 413, statusMessage: "File exceeds 10 MB" });
  const extension = file.filename.toLowerCase().split(".").pop() ?? "";
  const mimeType = types[extension];
  if (!mimeType) throw badRequest("Only PDF, TXT and MD files are allowed");
  if (extension === "pdf" && file.data.subarray(0, 4).toString() !== "%PDF") throw badRequest("Invalid PDF signature");
  if (extension !== "pdf" && file.data.includes(0)) throw badRequest("Invalid text file");
  const id = crypto.randomUUID();
  const storageKey = `${organizationId}/${id}.${extension}`;
  const directory = join(process.cwd(), "data", "uploads", organizationId);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await writeFile(join(process.cwd(), "data", "uploads", storageKey), file.data, { mode: 0o600 });
  const { db } = createDatabase(getEnv().DATABASE_URL);
  const [created] = await db.insert(documents).values({ id, organizationId, originalName: file.filename.slice(0, 255), storageKey, mimeType, sizeBytes: file.data.length, status: "stored" }).returning({ id: documents.id, originalName: documents.originalName, status: documents.status, sizeBytes: documents.sizeBytes });
  if (!created) throw createError({ statusCode: 500, statusMessage: "Document was not created" });
  await audit(tenant, { action: "document.uploaded", entityType: "document", entityId: id, description: `Документ «${created.originalName}» сохранён`, requestId: requestId(event) });
  setResponseStatus(event, 201);
  return created;
});
