import { NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { verifyOrigin } from "@/lib/security/csrf";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { ApiError, errorResponse, successResponse } from "@/lib/api/errors";

const entry = z.object({
  subject: z.string().trim().min(1).max(200),
  body: z.string().max(20000).default(""),
  sent_at: z.iso.datetime({ offset: true }),
  reply_status: z.enum(["awaiting_reply", "replied", "no_reply"]).default("awaiting_reply"),
}).strict();
type Context = { params: Promise<{ id: string }> };

async function owner(request: NextRequest, context: Context) {
  if (request.method !== "GET" && !verifyOrigin(request)) throw ApiError.forbidden("Invalid request origin.");
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) throw ApiError.badRequest("Invalid contact ID.");
  const client = await createClient();
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) throw ApiError.unauthorized();
  if (!(await checkRateLimit(`contact-history:${user.id}`, { maxRequests: 60, windowMs: 60000 })).allowed) {
    throw ApiError.tooManyRequests();
  }
  const contact = await client.from("contacts").select("id").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (contact.error) throw ApiError.internal("Could not load contact.");
  if (!contact.data) throw ApiError.notFound("Contact not found.");
  return { client, id, user };
}

export async function GET(request: NextRequest, context: Context) {
  try {
    const { client, id, user } = await owner(request, context);
    const { data, error } = await client.from("contact_messages").select("*")
      .eq("contact_id", id).eq("user_id", user.id).order("sent_at", { ascending: false }).limit(100);
    if (error) throw ApiError.internal("Could not load message history.");
    return successResponse({ messages: data ?? [] });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest, context: Context) {
  try {
    const { client, id, user } = await owner(request, context);
    const parsed = entry.safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw ApiError.badRequest("Enter a subject, valid sent date and reply status.");
    const { data, error } = await client.from("contact_messages")
      .insert({ ...parsed.data, contact_id: id, user_id: user.id }).select().single();
    if (error) throw ApiError.internal("Could not save message.");
    return successResponse({ message: data }, 201);
  } catch (error) { return errorResponse(error); }
}

export async function PATCH(request: NextRequest, context: Context) {
  try {
    const { client, id, user } = await owner(request, context);
    const parsed = entry.partial().extend({ id: z.uuid() }).strict().safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw ApiError.badRequest("Invalid message update.");
    const { id: messageId, ...updates } = parsed.data;
    const { data, error } = await client.from("contact_messages").update(updates)
      .eq("id", messageId).eq("contact_id", id).eq("user_id", user.id).select().maybeSingle();
    if (error) throw ApiError.internal("Could not update message.");
    if (!data) throw ApiError.notFound("Message not found.");
    return successResponse({ message: data });
  } catch (error) { return errorResponse(error); }
}

export async function DELETE(request: NextRequest, context: Context) {
  try {
    const { client, id, user } = await owner(request, context);
    const messageId = request.nextUrl.searchParams.get("message");
    if (!z.uuid().safeParse(messageId).success) throw ApiError.badRequest("Invalid message ID.");
    const { data, error } = await client.from("contact_messages").delete()
      .eq("id", messageId).eq("contact_id", id).eq("user_id", user.id).select("id").maybeSingle();
    if (error) throw ApiError.internal("Could not delete message.");
    if (!data) throw ApiError.notFound("Message not found.");
    return successResponse({ success: true });
  } catch (error) { return errorResponse(error); }
}
