import { expect, it } from "vitest";
import { parseFollowUps } from "@/lib/features/chat-follow-ups";

it("removes surrounding spaces and brackets from actionable follow-up buttons", () => {
  expect(parseFollowUps("An answer.\nFOLLOW_UPS: [Practice an introduction] | [Plan my preparation]")).toEqual({
    content: "An answer.", suggestions: ["Practice an introduction", "Plan my preparation"],
  });
});
it("keeps normal messages intact and limits follow-ups to three nonempty choices", () => {
  expect(parseFollowUps("An answer.")).toEqual({ content: "An answer.", suggestions: [] });
  expect(parseFollowUps("Answer\nFOLLOW_UPS: [] | [One] | Two | Three | Four").suggestions).toEqual(["One", "Two", "Three"]);
});
