import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { makeChain } from "@/tests/helpers/supabase-mock";
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/security/csrf", () => ({ verifyOrigin: vi.fn(() => true) }));
vi.mock("@/lib/security/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));
import { createClient } from "@/lib/supabase/server";
import { verifyOrigin } from "@/lib/security/csrf";
import { GET, POST, PATCH } from "@/app/api/networking/contacts/[id]/messages/route";
const contactId = "20000000-0000-4000-8000-000000000001";
const messageId = "30000000-0000-4000-8000-000000000001";
const context = { params: Promise.resolve({ id: contactId }) };
const body = { subject: "Follow up", sent_at: "2026-12-03T12:00:00Z" };
const request = (method: string, data?: unknown) => new NextRequest(`http://localhost/api/networking/contacts/${contactId}/messages`, {
  method, ...(data ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) } : {}),
});
function setup(user: unknown = { id: "owner" }, owned = true, message: unknown = { id: messageId }) {
  const messages = makeChain({ data: message, error: null });
  const parent = makeChain({ data: owned ? { id: contactId } : null, error: null });
  const client = { auth: { getUser: vi.fn(async () => ({ data: { user }, error: null })) },
    from: vi.fn((table: string) => table === "contacts" ? parent : messages) };
  vi.mocked(createClient).mockResolvedValue(client as never);
  return { client, messages, parent };
}
beforeEach(() => { vi.clearAllMocks(); vi.mocked(verifyOrigin).mockReturnValue(true); });
it("requires authentication and rejects cross-origin writes", async () => {
  setup(null);
  expect((await GET(request("GET"), context)).status).toBe(401);
  vi.mocked(verifyOrigin).mockReturnValue(false);
  expect((await POST(request("POST", body), context)).status).toBe(403);
});
it("does not write to another user's contact", async () => {
  const { messages } = setup({ id: "owner" }, false);
  expect((await POST(request("POST", body), context)).status).toBe(404);
  expect(messages.insert).not.toHaveBeenCalled();
});
it("rejects owner spoofing and saves valid records with the authenticated owner", async () => {
  const { messages } = setup();
  expect((await POST(request("POST", { ...body, user_id: "victim" }), context)).status).toBe(400);
  expect((await POST(request("POST", body), context)).status).toBe(201);
  expect(messages.insert).toHaveBeenCalledWith(expect.objectContaining({ contact_id: contactId, user_id: "owner" }));
});
it("scopes message updates to the owner, parent contact and message ID", async () => {
  const { messages } = setup();
  expect((await PATCH(request("PATCH", { id: messageId, reply_status: "replied" }), context)).status).toBe(200);
  expect(messages.eq).toHaveBeenCalledWith("user_id", "owner");
  expect(messages.eq).toHaveBeenCalledWith("contact_id", contactId);
  expect(messages.eq).toHaveBeenCalledWith("id", messageId);
});
