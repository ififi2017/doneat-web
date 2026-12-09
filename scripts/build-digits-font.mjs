// Builds static/fonts/doneat-digits.woff2: Roboto Flex pinned to the same
// instance as the iOS and Android apps (width 151, weight 1000, optical size
// 144), keeping only the characters the big numbers use. Every other axis is
// pinned to its default, so the result is a small static font.
//
// Source: Roboto Flex from Google Fonts (OFL-1.1), via @fontsource-variable.
// Run `npm run font:digits` after changing the source version or the
// characters, and commit the output.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import subsetFont from "subset-font";

const require = createRequire(import.meta.url);
const source = require.resolve(
  "@fontsource-variable/roboto-flex/files/roboto-flex-latin-full-normal.woff2",
);

/** Digits, separators and signs; − is U+2212 MINUS SIGN. */
export const DIGIT_CHARS = "0123456789:.,%+−";

const axes = {
  wdth: 151,
  wght: 1000,
  opsz: 144,
  GRAD: 0,
  slnt: 0,
  XOPQ: 96,
  XTRA: 468,
  YOPQ: 79,
  YTAS: 750,
  YTDE: -203,
  YTFI: 738,
  YTLC: 514,
  YTUC: 712,
};

const out = new URL("../static/fonts/doneat-digits.woff2", import.meta.url);
const font = await subsetFont(await readFile(source), DIGIT_CHARS, {
  targetFormat: "woff2",
  variationAxes: axes,
});
await mkdir(new URL(".", out), { recursive: true });
await writeFile(out, font);
console.log(`doneat-digits.woff2: ${font.length} bytes`);
