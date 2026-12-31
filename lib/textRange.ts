import { type Span, trimSpan, wordEdge } from "./articleText";

// Between offsets in the text of an element and places on the page

// Each text node with its offset
const textNodes = (root: HTMLElement) => {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: { node: Text; at: number }[] = [];
  let at = 0;
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!(node instanceof Text)) continue;
    nodes.push({ node, at });
    at += node.length;
  }
  return nodes;
};

export const toRange = (root: HTMLElement, { start, end }: Span) => {
  const range = document.createRange();
  let started = false;
  for (const { node, at } of textNodes(root)) {
    if (!started && start < at + node.length) {
      range.setStart(node, start - at);
      started = true;
    }
    if (started && end <= at + node.length) {
      range.setEnd(node, end - at);
      break;
    }
  }
  return range;
};

// Of the lines of text. An element that is in the range completely also counts,
// with its box, but never comes first or last.
export const rectsOf = (range: Range) =>
  [...range.getClientRects()].filter((rect) => rect.width > 0);

const offsetOf = (root: HTMLElement, node: Node, offset: number) => {
  const range = document.createRange();
  range.selectNodeContents(root);
  range.setEnd(node, offset);
  return range.toString().length;
};

// The part of the element that is selected, null if nothing is.
export const selectedSpan = (root: HTMLElement): Span | null => {
  const selection = getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  if (!range.intersectsNode(root)) return null;

  const text = root.textContent;
  return trimSpan(text, {
    start: root.contains(range.startContainer)
      ? offsetOf(root, range.startContainer, range.startOffset)
      : 0,
    end: root.contains(range.endContainer)
      ? offsetOf(root, range.endContainer, range.endOffset)
      : text.length,
  });
};

const BLOCKS =
  "p, li, h1, h2, h3, h4, h5, h6, blockquote, pre, td, th, dt, dd, figcaption, summary, div";

// As plain text, with an empty line between paragraphs.
export const quoteOf = (root: HTMLElement, span: Span) => {
  const range = toRange(root, span);
  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT
  );
  let quote = "";
  let last: Element | null = null;
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!range.intersectsNode(node)) continue;
    if (node.nodeName === "BR") quote += "\n";
    if (!(node instanceof Text)) continue;

    const part = node.data.slice(
      node === range.startContainer ? range.startOffset : 0,
      node === range.endContainer ? range.endOffset : undefined
    );
    if (!part.trim()) {
      if (part && quote && !/\s$/.test(quote)) quote += " ";
      continue;
    }
    const block = node.parentElement?.closest(BLOCKS) ?? root;
    if (last && block !== last) quote = `${quote.trimEnd()}\n\n`;
    last = block;
    const text = block.closest("pre") ? part : part.replace(/\s+/g, " ");
    quote += /\s$/.test(quote) && !block.closest("pre") ? text.trimStart() : text;
  }
  return quote.trim();
};

const distance = (rect: DOMRect, x: number, y: number) =>
  // A line above or below is further away than any place in the same line.
  Math.max(rect.top - y, 0, y - rect.bottom) * 50 +
  Math.max(rect.left - x, 0, x - rect.right);

// The offset of the word nearest to a point: its start or its end.
export const wordAt = (root: HTMLElement, x: number, y: number, edge: "start" | "end") => {
  const range = document.createRange();
  let nearest: { node: Text; at: number } | undefined;
  let least = Infinity;
  for (const { node, at } of textNodes(root)) {
    if (!node.data.trim()) continue;
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) {
      if (distance(rect, x, y) >= least) continue;
      least = distance(rect, x, y);
      nearest = { node, at };
    }
  }
  if (!nearest) return;

  const { node, at } = nearest;
  let index = 0;
  least = Infinity;
  for (let i = 0; i < node.length; i++) {
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    const rect = range.getBoundingClientRect();
    if (!rect.width || distance(rect, x, y) >= least) continue;
    least = distance(rect, x, y);
    index = i;
  }

  // A word can go on in the next node, as in <b>wo</b>rd, but not in the next
  // paragraph, which need not have a space before it.
  const block = node.parentElement?.closest(BLOCKS);
  const own = block && root.contains(block) ? block : root;
  const from = own === root ? 0 : offsetOf(root, own, 0);
  return from + wordEdge(own.textContent, at + index - from, edge);
};

const RTL_LETTER =
  /(?=\p{L})[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u;

// Text in these has no influence on the direction of the text around them, nor
// the other way round.
const ISOLATES = "code, bdi, [dir]";

// The direction a character runs in, as the browser decides it: a Latin word or
// a number in Arabic text still runs from left to right. Punctuation follows the
// letters around it if they agree, and otherwise the paragraph.
const isRightToLeft = (root: HTMLElement, character: Range, element: Element) => {
  const text = character.toString();
  if (/\p{L}/u.test(text)) return RTL_LETTER.test(text);
  if (/\p{N}/u.test(text)) return false;

  const block = element.closest(`${BLOCKS}, ${ISOLATES}`);
  const own = block && root.contains(block) ? block : root;
  const around = document.createRange();
  const letters = () => {
    const part = around.cloneContents();
    for (const isolate of part.querySelectorAll(ISOLATES)) isolate.remove();
    return part.textContent.match(/\p{L}/gu);
  };
  around.selectNodeContents(own);
  around.setEnd(character.startContainer, character.startOffset);
  const before = letters()?.at(-1);
  around.selectNodeContents(own);
  around.setStart(character.endContainer, character.endOffset);
  const after = letters()?.at(0);

  const base = getComputedStyle(element).direction === "rtl";
  const isRtl = (letter?: string) => (letter ? RTL_LETTER.test(letter) : base);
  return isRtl(before) === isRtl(after) ? isRtl(before) : base;
};

// The line at one end of the span, and the side of it where the span begins or
// ends: that depends on the direction of the character there.
export const edgeOf = (root: HTMLElement, span: Span, edge: "start" | "end") => {
  const character =
    edge === "start"
      ? { start: span.start, end: span.start + 1 }
      : { start: span.end - 1, end: span.end };
  const range = toRange(root, character);
  const rect =
    rectsOf(range).at(0) ?? rectsOf(toRange(root, span)).at(edge === "start" ? 0 : -1);
  const element = range.startContainer.parentElement;
  if (!rect || !element) return;
  const isRtl = isRightToLeft(root, range, element);
  const isLeft = isRtl === (edge === "end");
  return {
    x: isLeft ? rect.left : rect.right,
    inside: isLeft ? rect.left + 2 : rect.right - 2,
    top: rect.top,
    bottom: rect.bottom,
  };
};
