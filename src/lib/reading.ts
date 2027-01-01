// Word counts and reading times for a post, worked out at build time from its
// Markdown or MDX source. Only prose counts: code blocks, MDX comments, imports
// and component tags (photo stacks, maps) are left out, so photos add no time.

export const WORDS_PER_MINUTE = 230;

export interface ReadingStats {
  words: number;
  minutes: number;
  // Words inside ==marks==, which is what Skim mode shows. Zero for posts without marks.
  skimWords: number;
  skimMinutes: number;
  // Words under each h2 and h3, keyed by heading slug. An h2 includes its h3s.
  sections: Record<string, number>;
}

interface Heading {
  depth: number;
  slug: string;
}

const WORD = /[\p{L}\p{N}]+(?:['’.-][\p{L}\p{N}]+)*/gu;
const countWords = (text: string) => text.match(WORD)?.length ?? 0;
export const minutesFor = (words: number) => (words === 0 ? 0 : Math.max(1, Math.round(words / WORDS_PER_MINUTE)));

// Blank out a match but keep its line breaks, so headings stay on their own lines.
const blank = (match: string) => match.replace(/[^\n]/g, "");

function prose(body: string) {
  return body
    .replace(/^(```|~~~)[\s\S]*?^\1/gm, blank)
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, blank)
    .replace(/^(import|export)\s.*$/gm, "")
    .replace(/<[A-Za-z/][^>]*>/g, blank)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "");
}

export function readingStats(body: string, headings: Heading[]): ReadingStats {
  const text = prose(body);
  const words = countWords(text);
  const skimWords = [...text.matchAll(/==([^=]+?)==/g)].reduce((sum, match) => sum + countWords(match[1]), 0);

  // Split the text at its h2 to h6 headings, in order.
  const found: { depth: number; words: number }[] = [];
  for (const line of text.split("\n")) {
    const heading = line.match(/^(#{2,6})\s+(.*)$/);
    if (heading) found.push({ depth: heading[1].length, words: countWords(heading[2]) });
    else if (found.length > 0) found[found.length - 1].words += countWords(line);
  }

  // Match them to Astro's headings by position. If the two disagree, for example
  // because a component renders its own heading, skip per-section times.
  const rendered = headings.filter((heading) => heading.depth >= 2);
  const sections: Record<string, number> = {};
  if (rendered.length === found.length && rendered.every((heading, i) => heading.depth === found[i].depth)) {
    found.forEach((heading, i) => {
      let total = heading.words;
      for (let j = i + 1; j < found.length && found[j].depth > heading.depth; j++) total += found[j].words;
      sections[rendered[i].slug] = total;
    });
  }

  return { words, minutes: minutesFor(words), skimWords, skimMinutes: minutesFor(skimWords), sections };
}
