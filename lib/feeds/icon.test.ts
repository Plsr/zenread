import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeDataUrl, findIcons, imageType } from "./icon.ts";

const PAGE = "https://example.com/blog/";
const ICO = "https://example.com/favicon.ico";

test("findIcons falls back to /favicon.ico", () => {
  assert.deepEqual(findIcons("", PAGE), [ICO]);
  assert.deepEqual(findIcons('<link rel="mask-icon" href="/m.svg">', PAGE), [ICO]);
});

test("findIcons puts the smallest sharp icon first and the touch icon last", () => {
  const html = `<link rel="apple-touch-icon" href="/touch.png">
    <link rel="icon" sizes="16x16" href="/16.png">
    <link rel="icon" sizes="512x512" href="/512.png">
    <link rel="ICON" sizes="32x32 64x64" href="64.png">
    <link rel="shortcut icon" href="/plain.png">`;
  assert.deepEqual(findIcons(html, PAGE), [
    "https://example.com/blog/64.png",
    "https://example.com/512.png",
    "https://example.com/plain.png",
    ICO,
    "https://example.com/touch.png",
  ]);
});

test("findIcons respects <base>, keeps data: URLs and skips the rest", () => {
  const html = `<base href="https://cdn.example/a/">
    <link rel="icon" href="icon.svg">
    <link rel="icon" href="dark.svg" media="(prefers-color-scheme: dark)">
    <link rel="icon" href="data:image/png;base64,AAAA">
    <link rel="icon" href="javascript:alert(1)">`;
  assert.deepEqual(findIcons(html, PAGE), [
    "https://cdn.example/a/icon.svg",
    "data:image/png;base64,AAAA",
    ICO,
  ]);
});

test("decodeDataUrl reads base64 and escaped text", () => {
  assert.equal(decodeDataUrl("data:text/plain;base64,aGk=")?.toString(), "hi");
  assert.equal(decodeDataUrl("data:image/svg+xml,%3Csvg/>")?.toString(), "<svg/>");
  assert.equal(decodeDataUrl("data:image/svg+xml,100%"), null);
  assert.equal(decodeDataUrl("data:"), null);
});

test("imageType goes by the content", () => {
  for (const [content, expected] of [
    ["\x89PNG\r\n\x1a\n", "image/png"],
    ["\0\0\x01\0\x01\0", "image/x-icon"],
    ["RIFF1234WEBPVP8 ", "image/webp"],
    ['<?xml version="1.0"?><!-- a --><svg xmlns="x">', "image/svg+xml"],
    ["<svg>", "image/svg+xml"],
    ["<!doctype html><svg>", null],
    ["<!-- a --><!doctype html><svg>", null],
    ['<?xml version="1.0"?><html><svg>', null],
    ["Not found", null],
    ["", null],
  ] as const) {
    assert.equal(imageType(Buffer.from(content, "latin1")), expected, content);
  }
});
