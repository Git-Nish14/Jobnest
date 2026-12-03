import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const first = "10000000-0000-4000-8000-000000000001";
const second = "10000000-0000-4000-8000-000000000002";
const third = "10000000-0000-4000-8000-000000000003";
const contact = "20000000-0000-4000-8000-000000000001";
const db = new PGlite({ extensions: { pgcrypto } });

beforeAll(async () => {
  await db.exec(`
    CREATE EXTENSION pgcrypto;
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users (id uuid PRIMARY KEY, raw_user_meta_data jsonb NOT NULL DEFAULT '{}');
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    CREATE FUNCTION public.set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
    CREATE TABLE public.contacts (id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id));
    GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
    INSERT INTO auth.users(id) VALUES ('${first}'), ('${second}');
    INSERT INTO public.contacts(id, user_id) VALUES ('${contact}', '${first}');
  `);
  for (const file of ["20240101000046_feature_flags_referrals.sql", "20240101000058_contact_message_history.sql",
    "20240101000059_weekly_digest_deliveries.sql", "20240101000060_growth_attribution_rewards.sql"]) {
    await db.exec(readFileSync(resolve("../supabase/migrations", file), "utf8"));
  }
}, 30000);
afterAll(async () => { await db.close(); });

describe("growth and delivery migrations in PostgreSQL", () => {
  it("persists message history and enforces the parent contact's owner", async () => {
    await db.exec("SET ROLE authenticated");
    try {
      await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [first]);
      const saved = await db.query<{ id: string }>(`INSERT INTO contact_messages(contact_id,user_id,subject,sent_at)
        VALUES ($1,$2,'Coffee chat follow-up',now()) RETURNING id`, [contact, first]);
      await db.query("UPDATE contact_messages SET reply_status='replied' WHERE id=$1", [saved.rows[0].id]);
      expect((await db.query("SELECT subject, reply_status FROM contact_messages")).rows).toEqual([
        { subject: "Coffee chat follow-up", reply_status: "replied" },
      ]);
      await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [second]);
      expect((await db.query("SELECT * FROM contact_messages")).rows).toEqual([]);
      await expect(db.query(`INSERT INTO contact_messages(contact_id,user_id,subject,sent_at)
        VALUES ($1,$2,'Other user',now())`, [contact, second])).rejects.toThrow(/foreign key/i);
    } finally { await db.exec("RESET ROLE"); }
  });

  it("attributes a new signup once and blocks self-referrals", async () => {
    await db.query("INSERT INTO user_referral_codes(user_id,code) VALUES ($1,'abcd1234')", [first]);
    await db.query("INSERT INTO auth.users(id,raw_user_meta_data) VALUES ($1,$2)", [third, { referral_code: "abcd1234" }]);
    await db.query("SELECT record_referral_signup('abcd1234',$1)", [third]);
    await db.query("SELECT record_referral_signup('abcd1234',$1)", [first]);
    expect((await db.query("SELECT signup_count FROM user_referral_codes")).rows).toEqual([{ signup_count: 1 }]);
    expect((await db.query("SELECT referrer_id,referee_id FROM user_referral_events")).rows).toEqual([{ referrer_id: first, referee_id: third }]);
  });

  it("grants two durable rewards once, with exclusive claims and replay recovery", async () => {
    const original = await db.query<{ id: string }>("SELECT * FROM prepare_referral_rewards($1,'invoice-1',900,'usd')", [third]);
    expect(original.rows).toHaveLength(2);
    const replay = await db.query<{ id: string }>("SELECT * FROM prepare_referral_rewards($1,'invoice-2',1200,'usd')", [third]);
    expect(replay.rows.map(row => row.id)).toEqual(original.rows.map(row => row.id));
    expect((await db.query("SELECT converted_count FROM user_referral_codes")).rows).toEqual([{ converted_count: 1 }]);
    for (const [i, reward] of original.rows.entries()) {
      const token = "30000000-0000-4000-8000-000000000001";
      expect((await db.query("SELECT claim_referral_reward($1,$2) AS claimed", [reward.id, token])).rows).toEqual([{ claimed: true }]);
      expect((await db.query("SELECT claim_referral_reward($1,$2) AS claimed", [reward.id, token])).rows).toEqual([{ claimed: false }]);
      await db.query("SELECT complete_referral_reward($1,$2,$3)", [reward.id, token, `credit-${i}`]);
    }
    expect((await db.query("SELECT reward_granted FROM user_referral_events")).rows).toEqual([{ reward_granted: true }]);
    expect((await db.query("SELECT * FROM prepare_referral_rewards($1,'invoice-1',900,'usd')", [third])).rows).toEqual([]);
  });

  it("denies user calls to reward grants, attribution RPCs and experiment writes", async () => {
    await db.exec("SET ROLE authenticated");
    try {
      await expect(db.query("SELECT record_referral_signup('abcd1234',$1)", [second])).rejects.toThrow(/permission denied/i);
      await expect(db.query("SELECT * FROM prepare_referral_rewards($1,'fake',900,'usd')", [third])).rejects.toThrow(/permission denied/i);
      await expect(db.query("SELECT * FROM referral_rewards")).rejects.toThrow(/permission denied/i);
      await expect(db.query("SELECT * FROM pricing_experiment_events")).rejects.toThrow(/permission denied/i);
    } finally { await db.exec("RESET ROLE"); }
  });

  it("deduplicates experiment events and weekly digest attempts in the database", async () => {
    await db.query(`INSERT INTO pricing_experiment_events(visitor_id,variant,event,event_key)
      VALUES ($1,'a','impression','same') ON CONFLICT DO NOTHING`, [first]);
    await db.query(`INSERT INTO pricing_experiment_events(visitor_id,variant,event,event_key)
      VALUES ($1,'a','impression','same') ON CONFLICT DO NOTHING`, [first]);
    expect((await db.query("SELECT count(*)::int AS total FROM pricing_experiment_events")).rows).toEqual([{ total: 1 }]);
    await db.query("INSERT INTO weekly_digest_deliveries(user_id,local_week,timezone) VALUES ($1,'2026-W49','America/New_York')", [first]);
    const duplicate = await db.query("INSERT INTO weekly_digest_deliveries(user_id,local_week,timezone) VALUES ($1,'2026-W49','Asia/Tokyo') ON CONFLICT DO NOTHING RETURNING user_id", [first]);
    expect(duplicate.rows).toEqual([]);
  });
});
