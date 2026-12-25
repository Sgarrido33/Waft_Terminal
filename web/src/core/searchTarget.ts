export type SearchResults = { current: number; total: number };

export type SearchTarget = {
  kind: "terminal" | "editor" | "git-history";
  setQuery: (query: string) => void;
  clearQuery: () => void;
  findNext?: (query: string) => void;
  findPrevious?: (query: string) => void;
  /** What the last find gave, or nothing while that is not known. */
  results?: () => SearchResults | undefined;
  focus: () => void;
};
