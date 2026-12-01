import { sampleProfile } from "@owb/osu";
import { describe, expect, it } from "vitest";
import { fetchProfile, LookupError, userQuery } from "./api";

describe("userQuery", () => {
  it.each([
    ["24636329", "24636329"],
    ["  2 ", "2"],
    ["ivwia", "@ivwia"],
    ["@ivwia", "@ivwia"],
    ["Example Player", "@Example Player"],
    ["[Tag]-x_y", "@[Tag]-x_y"],
    ["https://osu.ppy.sh/users/24636329", "24636329"],
    ["https://osu.ppy.sh/users/24636329/osu", "24636329"],
    ["osu.ppy.sh/u/peppy", "@peppy"],
    ["https://osu.ppy.sh/users/Example%20Player", "@Example Player"],
    ["@12345", "@12345"],
    ["99999999999", "@99999999999"],
  ])("reads %j as %j", (input, expected) => {
    expect(userQuery(input)).toBe(expected);
  });

  it.each(["", "   ", "0", "2147483648", "sixteen_chars_xx", "a<b>", "name/../x", "@"])(
    "rejects %j",
    (input) => {
      expect(userQuery(input)).toBeNull();
    },
  );
});

describe("fetchProfile", () => {
  const profile = sampleProfile();

  function fakeFetch(reply: Response | Error) {
    const urls: string[] = [];
    const fn = (async (url: string) => {
      urls.push(url);
      if (reply instanceof Error) throw reply;
      return reply;
    }) as typeof fetch;
    return { fn, urls };
  }

  it("asks the Worker for the user and mode", async () => {
    const f = fakeFetch(new Response(JSON.stringify(profile)));
    const result = await fetchProfile("https://api.test/", "@Example Player", "mania", {
      fetch: f.fn,
    });
    expect(result.username).toBe("Example Player");
    expect(f.urls).toEqual(["https://api.test/v1/users/@Example%20Player?mode=mania"]);
  });

  it.each([
    [404, "not_found"],
    [400, "invalid"],
    [429, "rate_limited"],
    [502, "unavailable"],
    [500, "unavailable"],
  ])("maps HTTP %i to %s", async (status, code) => {
    const f = fakeFetch(new Response("{}", { status }));
    await expect(
      fetchProfile("https://api.test", "1", "osu", { fetch: f.fn }),
    ).rejects.toMatchObject({ code });
  });

  it("reports network failures and bad answers", async () => {
    const offline = fakeFetch(new TypeError("Failed to fetch"));
    await expect(
      fetchProfile("https://api.test", "1", "osu", { fetch: offline.fn }),
    ).rejects.toEqual(expect.objectContaining({ code: "network" }));
    const junk = fakeFetch(new Response("<html>"));
    const error = await fetchProfile("https://api.test", "1", "osu", { fetch: junk.fn }).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(LookupError);
    expect((error as LookupError).code).toBe("unavailable");
  });
});
