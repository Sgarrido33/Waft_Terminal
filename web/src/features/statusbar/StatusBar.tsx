import type { WorkspaceEnv } from "@/core/commands";
import { CwdBreadcrumb } from "@/features/statusbar/CwdBreadcrumb";
import { WorkspaceEnvSelector } from "@/features/statusbar/WorkspaceEnvSelector";
import { Icon } from "@/ui/Icon";
import { Alert02Icon, CancelCircleIcon } from "@hugeicons/core-free-icons";
import { IS_WINDOWS } from "@/core/platform";
import { ReviewButton, type ReviewButtonProps } from "./ReviewButton";
import { type Element, lazy, Loading, Show } from "solid-js";

const PrivateBadge = lazy(() => import("./PrivateBadge"));

type Diagnostics = { errors: number; warnings: number };

export function StatusBar(props: {
  cwd: string | null;
  filePath?: string | null;
  home: string | null;
  onCd: (path: string) => void;
  showHidden?: boolean;
  environment?: WorkspaceEnv | null;
  onWorkspaceChange?: (env: WorkspaceEnv) => void;
  registerFolders?(button: HTMLButtonElement): void;
  privateActive: boolean;
  diagnostics?: Diagnostics;
  lspStatus?: Element;
  tabMenu?: Element;
  /** Model, context and limits of the session on screen. */
  usage?: Element;
  /** Panes that get what is typed, while they share the keyboard. */
  together?: { count: number; onStop(): void };
  review?: ReviewButtonProps;
}) {
  return (
    <footer class="flex h-8 shrink-0 items-center justify-between gap-3 pl-3 pr-4 text-[11px]">
      <div class="flex min-w-0 flex-1 items-center gap-2">
        {IS_WINDOWS && (
          <Show when={props.onWorkspaceChange}>
            {(onSelect) => (
              <WorkspaceEnvSelector
                environment={props.environment}
                onSelect={(env) => onSelect()(env)}
              />
            )}
          </Show>
        )}
        <CwdBreadcrumb
          cwd={props.cwd}
          filePath={props.filePath}
          home={props.home}
          showHidden={props.showHidden}
          environment={props.environment}
          onCd={props.onCd}
          registerFolders={props.registerFolders}
        />
        {props.tabMenu}
        {props.lspStatus}
        <Show when={props.diagnostics}>
          {(counts) => <DiagnosticsBadge counts={counts()} />}
        </Show>
        <Show when={props.privateActive}>
          <Loading>
            <PrivateBadge />
          </Loading>
        </Show>
      </div>
      {/* The gaps come from the padding of the buttons themselves. */}
      <div class="flex shrink-0 items-center gap-0.5">
        <Show when={props.together}>
          {(together) => (
            <button
              type="button"
              class="flex h-6 shrink-0 items-center rounded-md bg-amber-500/15 px-2 text-xs text-amber-700 outline-none transition-colors hover:bg-amber-500/25 focus-visible:ring-2 focus-visible:ring-ring/50 dark:text-amber-400"
              title="Stop typing in all of them"
              onClick={() => together().onStop()}
            >
              Typing in {together().count} panes
            </button>
          )}
        </Show>
        {props.usage}
        <Show when={props.review}>
          {(review) => <ReviewButton {...review()} />}
        </Show>
      </div>
    </footer>
  );
}

function DiagnosticsBadge(props: { counts: Diagnostics }) {
  return (
    <Show when={props.counts.errors || props.counts.warnings}>
      <span class="terax-pill-in flex shrink-0 cursor-default items-center gap-2 text-[10.5px] font-medium tabular-nums">
        <Show when={props.counts.errors > 0}>
          <span class="flex items-center gap-0.5 text-destructive">
            <Icon icon={CancelCircleIcon} size={11} strokeWidth={2} />
            {props.counts.errors}
            <span class="sr-only"> errors</span>
          </span>
        </Show>
        <Show when={props.counts.warnings > 0}>
          <span class="flex items-center gap-0.5 text-amber-700 dark:text-amber-400">
            <Icon icon={Alert02Icon} size={11} strokeWidth={2} />
            {props.counts.warnings}
            <span class="sr-only"> warnings</span>
          </span>
        </Show>
      </span>
    </Show>
  );
}
