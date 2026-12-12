import type {
  RawEvidenceItem,
  VerifiedEvidenceItem,
} from "@/types/analysis";

export type PageText = {
  page_number: number;
  page_text: string;
};

export type CitationVerificationContext = {
  stage: "analysis" | "chat" | "comparison" | "research";
  documentId?: string;
};

function normalizeForMatch(value: string) {
  return value
    .normalize("NFKC")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Handles words hyphenated across PDF line breaks. */
function removeLineBreakHyphenation(value: string) {
  return value.replace(/([a-z])-\s+([a-z])/g, "$1$2");
}

/**
 * Number-aware tokens used by the tolerant matcher. Decimal/thousands
 * separators stay attached to their number, so "0.5" never matches "0 5".
 */
function tokenizeForMatch(value: string) {
  return normalizeForMatch(value).match(/\d+(?:[.,]\d+)*|[\p{L}]+/gu) ?? [];
}

function exactPageMatch(pageText: string, normalizedQuote: string) {
  const normalizedPage = normalizeForMatch(pageText);

  if (normalizedPage.includes(normalizedQuote)) {
    return true;
  }

  return removeLineBreakHyphenation(normalizedPage).includes(
    removeLineBreakHyphenation(normalizedQuote),
  );
}

function containsTokenSequence(haystack: string[], needle: string[]) {
  if (needle.length === 0 || needle.length > haystack.length) {
    return false;
  }

  const haystackText = ` ${haystack.join(" ")} `;
  return haystackText.includes(` ${needle.join(" ")} `);
}

/**
 * Tolerant but conservative match: punctuation and whitespace may differ,
 * but the complete word/number sequence must appear contiguously and in order.
 * Paraphrases, reordered text and changed numbers still fail.
 */
function tokenSequencePageMatch(pageText: string, quoteTokens: string[]) {
  if (quoteTokens.length < 3) {
    return false;
  }

  return containsTokenSequence(tokenizeForMatch(pageText), quoteTokens);
}

function bestTokenOverlap(pages: PageText[], quoteTokens: string[]) {
  if (quoteTokens.length === 0) {
    return { page: null as number | null, ratio: 0 };
  }

  const uniqueQuoteTokens = new Set(quoteTokens);
  let best = { page: null as number | null, ratio: 0 };

  for (const page of pages) {
    const pageTokens = new Set(tokenizeForMatch(page.page_text));
    let present = 0;
    for (const token of uniqueQuoteTokens) {
      if (pageTokens.has(token)) {
        present += 1;
      }
    }
    const ratio = present / uniqueQuoteTokens.size;
    if (ratio > best.ratio) {
      best = { page: page.page_number, ratio };
    }
  }

  return best;
}

function spansAdjacentPages(pages: PageText[], quote: string) {
  const normalizedQuote = normalizeForMatch(quote);
  const quoteTokens = tokenizeForMatch(quote);

  for (let index = 0; index < pages.length - 1; index += 1) {
    const combinedText = `${pages[index].page_text} ${pages[index + 1].page_text}`;

    if (
      exactPageMatch(combinedText, normalizedQuote) ||
      containsTokenSequence(tokenizeForMatch(combinedText), quoteTokens)
    ) {
      return `${pages[index].page_number}+${pages[index + 1].page_number}`;
    }
  }

  return null;
}

function pageMatchesQuote(pageText: string, quote: string) {
  const normalizedQuote = normalizeForMatch(quote);

  if (normalizedQuote.length < 12) {
    return false;
  }

  return (
    exactPageMatch(pageText, normalizedQuote) ||
    tokenSequencePageMatch(pageText, tokenizeForMatch(quote))
  );
}

export function verifyEvidenceItem(
  item: RawEvidenceItem,
  pages: PageText[],
): VerifiedEvidenceItem {
  const matchingPages = pages
    .filter((page) => pageMatchesQuote(page.page_text, item.quote))
    .map((page) => page.page_number);

  if (matchingPages.length === 0) {
    return {
      text: item.text,
      quote: item.quote,
      verified: false,
      verifiedPage: null,
    };
  }

  return {
    text: item.text,
    quote: item.quote,
    verified: true,
    verifiedPage: matchingPages.includes(item.page)
      ? item.page
      : matchingPages[0],
  };
}

function logUnverifiedCitation(
  item: RawEvidenceItem,
  pages: PageText[],
  context: CitationVerificationContext,
) {
  const normalizedQuote = normalizeForMatch(item.quote);
  const quoteTokens = tokenizeForMatch(item.quote);
  const exactPages = pages
    .filter((page) => exactPageMatch(page.page_text, normalizedQuote))
    .map((page) => page.page_number);
  const tokenPages = pages
    .filter((page) => tokenSequencePageMatch(page.page_text, quoteTokens))
    .map((page) => page.page_number);
  const best = bestTokenOverlap(pages, quoteTokens);
  const span = spansAdjacentPages(pages, item.quote);

  const reason =
    normalizedQuote.length < 12
      ? "too_short"
      : span
        ? "cross_page"
        : best.ratio >= 0.9
          ? "near_match_paraphrase_or_extraction"
          : "no_close_match";

  // Safe diagnostics only: no quote text, page text or document content.
  console.warn(
    `[citation] unverified stage=${context.stage} document=${context.documentId ?? "none"} claimedPage=${item.page} quoteChars=${item.quote.length} quoteTokens=${quoteTokens.length} exactPages=${exactPages.join("|") || "none"} tokenPages=${tokenPages.join("|") || "none"} bestPage=${best.page ?? "none"} bestTokenRatio=${best.ratio.toFixed(2)} span=${span ?? "none"} reason=${reason}`,
  );
}

export function verifyEvidenceList(
  items: RawEvidenceItem[],
  pages: PageText[],
  context: CitationVerificationContext = { stage: "analysis" },
): VerifiedEvidenceItem[] {
  return items.map((item) => {
    const result = verifyEvidenceItem(item, pages);

    if (!result.verified) {
      logUnverifiedCitation(item, pages, context);
    }

    return result;
  });
}
