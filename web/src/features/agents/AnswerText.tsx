import { loadRichMarkdown } from "@/features/markdown";
import { itemDoor } from "@/features/github/door";
import { Loading, lazy } from "solid-js";

const RichMarkdown = lazy(loadRichMarkdown, { export: "RichMarkdown" });

/** What an agent answered. HTML stays text, and nothing loads by itself. */
export function AnswerText(props: { text: string; folder?: string | null }) {
  const items = itemDoor(() => props.folder);
  return (
    <Loading>
      <RichMarkdown text={props.text} items={items} />
    </Loading>
  );
}
