import { describe, expect, it } from "vitest";

import {
  findUnavailableQuotes,
  transformUnavailableTweet,
} from "../../src/components/NavItems/tools/SNA/utils/snaDataTransformers";

// Shapes taken from a NotesUtiles profile timeline
const quotingTweet = (quotedStatusResult, quotedId, authorId) => ({
  rest_id: "100",
  core: { user_results: { result: { core: { screen_name: "NotesUtiles" } } } },
  legacy: {
    quoted_status_id_str: quotedId,
    quoted_status_permalink: {
      expanded: `https://twitter.com/${authorId}/status/${quotedId}`,
    },
  },
  quoted_status_result: quotedStatusResult,
});

const availableQuoted = {
  result: {
    __typename: "Tweet",
    rest_id: "200",
    core: {},
    legacy: { full_text: "still here" },
  },
};

describe("findUnavailableQuotes", () => {
  it("reports an empty quoted_status_result", () => {
    const found = findUnavailableQuotes(
      quotingTweet({}, "2131899887164051467", "1416458938548113410"),
    );
    expect(found).toHaveLength(1);
    expect(found[0].quotedId).toBe("2131899887164051467");
  });

  it("reports a TweetUnavailable result", () => {
    const found = findUnavailableQuotes(
      quotingTweet(
        { result: { __typename: "TweetUnavailable" } },
        "2128062717084786843",
        "1437424219017654275",
      ),
    );
    expect(found.map((f) => f.quotedId)).toEqual(["2128062717084786843"]);
  });

  it("ignores an available quoted tweet", () => {
    expect(
      findUnavailableQuotes(quotingTweet(availableQuoted, "200", "1")),
    ).toEqual([]);
  });

  it("does not report a bare reference as unavailable", () => {
    const bare = { result: { __typename: "Tweet", rest_id: "200" } };
    expect(findUnavailableQuotes(quotingTweet(bare, "200", "1"))).toEqual([]);
  });

  it("ignores a tweet that quotes nothing", () => {
    expect(findUnavailableQuotes({ rest_id: "1", legacy: {} })).toEqual([]);
  });
});

describe("transformUnavailableTweet", () => {
  it("keeps the id, the author id and the type", () => {
    const quoting = quotingTweet(
      {},
      "2131899887164051467",
      "1416458938548113410",
    );
    const row = transformUnavailableTweet(
      "2131899887164051467",
      undefined,
      quoting,
    );

    expect(row).toMatchObject({
      id: "2131899887164051467",
      entryType: "unavailableTweet",
      userId: "1416458938548113410",
      username: "",
      unavailableType: "NoResult",
      unavailableReason: "",
      tweetLink: "https://x.com/i/status/2131899887164051467",
    });
  });

  it("keeps the reason when X gives one", () => {
    const row = transformUnavailableTweet(
      "1",
      { __typename: "TweetUnavailable", reason: "Suspended" },
      quotingTweet({}, "1", "42"),
    );
    expect(row.unavailableType).toBe("TweetUnavailable");
    expect(row.unavailableReason).toBe("Suspended");
  });
});
