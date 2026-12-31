// Turns ==words== in a post into <mark class="gist">words</mark>.
// Skim mode keeps these words dark and fades the rest of the sentence.
// This is a Sätteri plugin, the Markdown engine Astro 7 uses for .md and .mdx.
// A mark must sit inside one run of plain text: ==a *b* c== is left alone.

const PATTERN = /==([^=]+?)==/g;

export const gistPlugin = {
  name: "gist",
  text(node, ctx) {
    if (!node.value.includes("==")) return;
    const parts = [];
    let last = 0;
    for (const match of node.value.matchAll(PATTERN)) {
      if (match.index > last) parts.push({ type: "text", value: node.value.slice(last, match.index) });
      parts.push({
        type: "strong",
        data: { hName: "mark", hProperties: { className: ["gist"] } },
        children: [{ type: "text", value: match[1] }],
      });
      last = match.index + match[0].length;
    }
    if (parts.length === 0) return;
    if (last < node.value.length) parts.push({ type: "text", value: node.value.slice(last) });
    ctx.insertBefore(node, parts);
    ctx.removeNode(node);
  },
};
