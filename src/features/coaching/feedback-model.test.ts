import { expect, it } from "vitest";
import { youtubeVideoId } from "./feedback-model";

const id = "aBcd3fgh-J_";

it.each([
  `https://www.youtube.com/watch?v=${id}&t=20`,
  `https://youtu.be/${id}?si=tracking`,
  `https://m.youtube.com/shorts/${id}`,
  `https://youtube.com/live/${id}`,
])("accepts and extracts a YouTube video ID from %s", (url) => {
  expect(youtubeVideoId(url)).toBe(id);
});

it.each([
  `https://youtu.be.evil.test/${id}`,
  `https://evil.test/?v=${id}`,
  `https://youtube.com@evil.test/watch?v=${id}`,
  `https://youtube.com/playlist?list=${id}`,
  `https://youtu.be/${id}/extra`,
  `https://youtu.be/${id}0`,
  `http://youtu.be/${id}`,
  `<iframe src="https://youtu.be/${id}"></iframe>`,
])("rejects URLs that cannot safely identify a YouTube video (%s)", (url) => {
  expect(youtubeVideoId(url)).toBeNull();
});
