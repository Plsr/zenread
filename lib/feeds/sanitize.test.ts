import assert from "node:assert/strict";
import { test } from "node:test";
import { htmlToText, sanitizeArticle } from "./sanitize.ts";

const base = "https://site.test/posts/one";
const NEW_TAB = 'target="_blank" rel="noopener noreferrer"';
const clean = (html: string) => sanitizeArticle(html, base) ?? "";

test("removes everything that can run, submit or restyle", () => {
  for (const html of [
    "<script>alert(1)</script>",
    "<ScRiPt src=//evil.test/x.js></sCrIpT>",
    "<scr<script>ipt>alert(1)</script>",
    "<img src=x onerror=alert(1)>",
    "<img src=x onerror=alert(1)//",
    "<p onclick='alert(1)' style='position:fixed' class=fixed id=x>t</p>",
    "<a href='javascript:alert(1)'>t</a>",
    "<a href=' java\nscript:alert(1)'>t</a>",
    "<a href='&#106;avascript&colon;alert(1)'>t</a>",
    "<a href='data:text/html,<script>alert(1)</script>'>t</a>",
    "<a href='vbscript:x'>t</a>",
    "<img src='data:image/svg+xml,<svg onload=alert(1)>'>",
    "<img srcset='javascript:alert(1) 1x, data:x 2x' src=a.png>",
    "<video src=a.mp4 poster='javascript:alert(1)' onloadstart=alert(1)></video>",
    "<svg onload=alert(1)><script>alert(1)</script><a href='javascript:alert(1)'><animate attributeName=href values='javascript:alert(1)'/></a></svg>",
    "<math><mtext><table><mglyph><style><!--</style><img title='--&gt;&lt;img src=1 onerror=alert(1)&gt;'>",
    "<noscript><p title='</noscript><img src=x onerror=alert(1)>'>",
    "<style>*{display:none}</style>",
    "<form action=//evil.test><input name=password><button formaction=javascript:alert(1)>Go</button></form>",
    "<iframe src='https://evil.test/'></iframe>",
    "<iframe src='https://www.youtube.com.evil.test/embed/x'></iframe>",
    "<iframe src='javascript:alert(1)'></iframe>",
    "<iframe srcdoc='<script>alert(1)</script>'></iframe>",
    "<object data=x></object><embed src=x>",
    "<base href=//evil.test><meta http-equiv=refresh content='0;url=//evil.test'><link rel=stylesheet href=//evil.test>",
    "<template><script>alert(1)</script></template>",
  ]) {
    // Tags only, without titles: escaped text is harmless whatever it says.
    const tags =
      clean(html).match(/<[^>]*>/g)?.join("").replace(/ title="[^"]*"/g, "") ?? "";
    assert.doesNotMatch(
      tags,
      /script|\son\w+=|style|class=|id=|svg|math|form|input|button|iframe|srcset|data:|evil|object|embed|base|meta|link|template/i,
      html
    );
  }
  assert.equal(clean("a<script>alert(1)</script><style>x</style>b"), "ab");
});

test("keeps articles readable", () => {
  const article =
    '<h2>T</h2><p dir="rtl">a <strong>b</strong></p><pre><code>x &lt; y</code></pre>' +
    "<ul><li>c</li></ul><blockquote>d</blockquote><figure><figcaption>e</figcaption></figure>" +
    '<table><tr><td colspan="2">f</td></tr></table>';
  assert.equal(clean(article), article);
  assert.match(
    clean("<iframe src='//www.youtube.com/embed/x'></iframe>"),
    /src="https:\/\/www\.youtube\.com\/embed\/x".*sandbox=/
  );
  for (const host of ["www.youtube.com", "youtube.com", "youtube-nocookie.com"]) {
    const player = clean(`<iframe src='http://${host}/embed/x'></iframe>`);
    assert.ok(player.includes(`src="https://${host}/embed/x"`), host);
  }
  assert.match(clean("<video src=a.mp4></video>"), /controls/);
  assert.equal(clean("<form><p>text</p></form>"), "<p>text</p>");
});

test("makes links absolute", () => {
  assert.equal(clean("<a href='../two?a=1&amp;b=2'>t</a>"), `<a href="https://site.test/two?a=1&amp;b=2" ${NEW_TAB}>t</a>`);
  assert.equal(clean("<img src=/i.png alt=i>"), '<img src="https://site.test/i.png" alt="i" />');
  assert.equal(clean("<img src=//cdn.test/i.png>"), '<img src="https://cdn.test/i.png" />');
  assert.equal(clean("<a href=mailto:a@b.test>t</a>"), '<a href="mailto:a@b.test">t</a>');
});

test("marks links within the article and the places they lead to", () => {
  const jump = (href: string, link = base) =>
    / data-jump="([^"]*)"/.exec(sanitizeArticle(`<a href="${href}">1</a>`, link) ?? "")?.[1];
  assert.equal(
    clean("<a href='#note'>t</a>"),
    `<a href="${base}#note" data-jump="#note" ${NEW_TAB}>t</a>`
  );
  assert.equal(jump("http://www.site.test/posts/one/#fn:1"), "#fn:1");
  assert.equal(jump(`${base}#a`, `${base}/?utm_source=rss&utm_medium=feed`), "#a");
  assert.equal(jump("https://site.test/?p=1#a", "https://site.test/?utm_source=rss&p=1"), "#a");
  assert.equal(jump("https://site.test/posts/two#note"), undefined);
  assert.equal(jump("?p=2#note", "https://site.test/?p=1"), undefined);
  assert.equal(jump("https://other.test/posts/one#note"), undefined);
  assert.equal(jump(base), undefined);

  assert.equal(clean("<li id=fn:1>n</li>"), '<li data-anchor="#fn:1">n</li>');
  assert.equal(clean("<a name=n></a>"), '<a data-anchor="#n"></a>');
  assert.equal(
    clean("<a href=/two data-jump=#n data-anchor=#n>t</a>"),
    `<a href="https://site.test/two" ${NEW_TAB}>t</a>`
  );
  const encoded = jump("#fußnote");
  assert.equal(clean("<p id=fußnote>n</p>"), `<p data-anchor="${encoded}">n</p>`);
});

test("opens web links in a new tab, whatever the feed says", () => {
  assert.equal(
    clean("<a href=/two target=_top rel=opener>t</a>"),
    `<a href="https://site.test/two" ${NEW_TAB}>t</a>`
  );
});

test("refuses articles that would block the server", () => {
  assert.equal(sanitizeArticle("<p>".repeat(400_000), base), null);
  assert.equal(sanitizeArticle("<b>x</b>".repeat(13_000), base), null);
  assert.equal(sanitizeArticle("&amp;".repeat(26_000), base), null);
  assert.ok(sanitizeArticle("<b>x</b>".repeat(12_000) + "word ".repeat(100_000), base));
});

test("excerpts skip large tags at the start", () => {
  const large = "x".repeat(50_000);
  assert.equal(htmlToText(`<img src="data:image/png;base64,${large}"><p>Text</p>`), "Text");
  assert.equal(htmlToText(`<img srcset="${"a.png 1x, ".repeat(900)}">Text`), "Text");
  assert.equal(htmlToText(`Text<img src="${"x".repeat(9_000_000)}">`), "Text");
  assert.equal(htmlToText(`<script data-a="${large}">code</script>`), "");
});

test("text for excerpts", () => {
  assert.equal(
    htmlToText("<style>p{}</style><p>One &amp;amp; &lt;b&gt;</p><p>two<script>x</script></p><a hre"),
    "One &amp; <b> two"
  );
});
