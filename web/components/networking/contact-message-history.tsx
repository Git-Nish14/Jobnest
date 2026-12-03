"use client";

import { T, useLocale } from "@/components/locale-provider";
import { useId, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger, Button, Input, Label } from "@/components/ui";
import { formatDateTime } from "@/lib/utils/date";

interface Message {
  id: string; subject: string; body: string; sent_at: string;
  reply_status: "awaiting_reply" | "replied" | "no_reply";
}
const statuses = { awaiting_reply: "Awaiting reply", replied: "Replied", no_reply: "No reply" };

export function ContactMessageHistory({ contactId, name }: { contactId: string; name: string }) {
  const { t } = useLocale();
  const prefix = useId();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sentAt, setSentAt] = useState("");
  const endpoint = `/api/networking/contacts/${contactId}/messages`;

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch(endpoint);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not load message history.");
      setMessages(data.messages);
    } catch (error) { setError(error instanceof Error ? error.message : "Could not load message history."); }
    finally { setLoading(false); }
  }
  async function mutate(method: "POST" | "PATCH" | "DELETE", data: Record<string, unknown>) {
    if (busy) return false;
    setBusy(true); setError("");
    try {
      const response = await fetch(method === "DELETE" ? `${endpoint}?message=${data.id}` : endpoint, {
        method, headers: { "Content-Type": "application/json" },
        ...(method !== "DELETE" ? { body: JSON.stringify(data) } : {}),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not save message.");
      if (method === "DELETE") setMessages(current => current.filter(message => message.id !== data.id));
      else setMessages(current => [result.message, ...current.filter(message => message.id !== result.message.id)]
        .sort((a, b) => b.sent_at.localeCompare(a.sent_at)));
      return true;
    } catch (error) { setError(error instanceof Error ? error.message : "Could not save message."); return false; }
    finally { setBusy(false); }
  }
  return <Dialog open={open} onOpenChange={next => { setOpen(next); if (next) void load(); }}>
    <DialogTrigger asChild><Button variant="outline" size="sm"><T>Message history</T></Button></DialogTrigger>
    <DialogContent className="max-h-[85dvh] overflow-y-auto">
      <DialogTitle>{t("Messages with {name}").replace("{name}", name)}</DialogTitle>
      <DialogDescription><T>Keep a record of emails you have sent. Saving a log does not send an email. Showing the latest 100 messages.</T></DialogDescription>
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      {loading ? <p role="status"><T>Loading messages…</T></p> : <>
        <form className="grid gap-3" onSubmit={async event => {
          event.preventDefault();
          if (await mutate("POST", { subject, body, sent_at: new Date(sentAt).toISOString() })) {
            setSubject(""); setBody(""); setSentAt("");
          }
        }}>
          <div><Label htmlFor={`${prefix}-subject`}><T>Subject</T></Label><Input id={`${prefix}-subject`} value={subject} onChange={e => setSubject(e.target.value)} required maxLength={200} /></div>
          <div><Label htmlFor={`${prefix}-sent`}><T>Sent date</T></Label><Input id={`${prefix}-sent`} type="datetime-local" value={sentAt} onChange={e => setSentAt(e.target.value)} required /></div>
          <div><Label htmlFor={`${prefix}-body`}><T>Message notes</T></Label><textarea id={`${prefix}-body`} value={body} onChange={e => setBody(e.target.value)} maxLength={20000} className="w-full rounded-lg border border-border bg-background p-3" rows={3} /></div>
          <Button type="submit" disabled={busy}><T>{busy ? "Saving…" : "Log message"}</T></Button>
        </form>
        <div className="grid gap-3" aria-live="polite">
          {messages.length === 0 && <p className="text-sm text-muted-foreground"><T>No messages logged yet.</T></p>}
          {messages.map(message => <article key={message.id} className="rounded-lg border border-border p-3">
            <h3 className="break-words font-semibold">{message.subject}</h3>
            <p className="text-sm">{formatDateTime(message.sent_at)}</p>
            {message.body && <p className="whitespace-pre-wrap break-words text-sm">{message.body}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label className="text-sm"><T>Reply status</T>
                <select className="ml-2 min-h-11 rounded border border-border bg-background p-2" value={message.reply_status} disabled={busy}
                  onChange={e => void mutate("PATCH", { id: message.id, reply_status: e.target.value })}>
                  {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
                </select>
              </label>
              <Button variant="ghost" disabled={busy} onClick={() => {
                if (window.confirm(`Delete message log “${message.subject}”?`)) void mutate("DELETE", { id: message.id });
              }}><T>Delete log</T></Button>
            </div>
          </article>)}
        </div>
      </>}
    </DialogContent>
  </Dialog>;
}
