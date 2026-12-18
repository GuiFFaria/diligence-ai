import { describe, expect, it } from "vitest";
import { ApiError, INTERRUPTED } from "@/lib/api/errors";
import { deserialize, serialize, titleFrom, type StoreState } from "./conversations";

const state: StoreState = {
  activeId: "c1",
  conversations: [
    {
      id: "c1",
      title: "t",
      createdAt: 1,
      updatedAt: 2,
      turns: [
        { id: "a", question: "q1", status: "error", createdAt: 1, error: new ApiError(502, "x") },
        { id: "b", question: "q2", status: "pending", createdAt: 2 },
      ],
    },
  ],
};

describe("conversation storage", () => {
  it("round-trips and revives ApiError instances", () => {
    const back = deserialize(serialize(state));
    const err = back.conversations[0].turns[0].error;
    expect(err).toBeInstanceOf(ApiError);
    expect(err?.status).toBe(502);
    expect(back.activeId).toBe("c1");
  });

  it("turns unfinished requests into interrupted errors", () => {
    const turn = deserialize(serialize(state)).conversations[0].turns[1];
    expect(turn.status).toBe("error");
    expect(turn.error?.status).toBe(INTERRUPTED);
  });

  it("returns empty state for missing or corrupt data", () => {
    expect(deserialize(null).conversations).toEqual([]);
    expect(deserialize("{nope").conversations).toEqual([]);
    expect(deserialize('{"conversations":5}').conversations).toEqual([]);
  });

  it("drops an activeId that no longer exists", () => {
    const raw = JSON.parse(serialize(state));
    raw.activeId = "gone";
    expect(deserialize(JSON.stringify(raw)).activeId).toBeNull();
  });

  it("shortens long titles", () => {
    expect(titleFrom("a".repeat(100))).toHaveLength(58);
    expect(titleFrom("  hi \n there ")).toBe("hi there");
  });
});
