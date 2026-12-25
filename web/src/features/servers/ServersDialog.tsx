import {
  commands,
  type SshHost,
  type SshServer,
  type WorkspaceEnv,
} from "@/core/commands";
import { errorText } from "@/core/errorText";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { EntryRow, Removed } from "@/ui/EntryRow";
import { Input } from "@/ui/input";
import {
  createMemo,
  createSignal,
  createUniqueId,
  For,
  onSettled,
  Show,
} from "solid-js";
import { readAddress, sshCommand, targets } from "./sshCommand";

type Draft = { id: string; server?: SshServer };

export default function ServersDialog(props: {
  servers: readonly SshServer[];
  env?: WorkspaceEnv | null;
  onConnect(command: string): void;
  onDismiss(): void;
}) {
  const [configured, setConfigured] = createSignal<readonly SshHost[]>();
  const [query, setQuery] = createSignal("");
  const [draft, setDraft] = createSignal<Draft>();
  const [error, setError] = createSignal("");
  const [removed, setRemoved] = createSignal<{ item: SshServer; at: number }>();
  let search: HTMLInputElement | undefined;
  onSettled(() => {
    let active = true;
    void commands
      .sshHosts()
      .catch(() => [])
      .then((hosts) => {
        if (active) setConfigured(hosts);
      });
    return () => {
      active = false;
    };
  });
  const all = createMemo(() => targets(props.servers, configured() ?? []));
  const shown = createMemo(() => {
    const words = query().toLowerCase().split(/\s+/).filter(Boolean);
    return all().filter(({ name, detail }) => {
      const text = `${name} ${detail}`.toLowerCase();
      return words.every((word) => text.includes(word));
    });
  });
  const connect = (target?: ReturnType<typeof targets>[number]) => {
    if (target) props.onConnect(sshCommand(target, props.env));
  };
  const store = async (sshServers: SshServer[]) => {
    setError("");
    try {
      await commands.settingsUpdate({ sshServers }, null);
      return true;
    } catch (reason) {
      setError(errorText(reason));
      return false;
    }
  };
  const remove = async (item: SshServer) => {
    const at = props.servers.findIndex(({ id }) => id === item.id);
    if (await store(props.servers.filter(({ id }) => id !== item.id)))
      setRemoved({ item, at });
  };
  const restore = async ({ item, at }: { item: SshServer; at: number }) => {
    if (
      await store([
        ...props.servers.slice(0, at),
        item,
        ...props.servers.slice(at),
      ])
    )
      setRemoved(undefined);
  };
  const edit = (next: Draft) => {
    setError("");
    setRemoved(undefined);
    setDraft(next);
  };
  async function save(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    event.preventDefault();
    const current = draft();
    if (!current) return;
    const form = new FormData(event.currentTarget);
    const field = (name: string) => String(form.get(name) ?? "").trim();
    const typed = readAddress(field("host"));
    // The address is the last thing written when both say it.
    const port = typed.port || field("port");
    if (port && !(/^\d+$/.test(port) && +port >= 1 && +port <= 65535)) {
      setError("The port must be a number from 1 to 65535.");
      return;
    }
    const server: SshServer = {
      id: current.id,
      name: field("name") || typed.host,
      host: typed.host,
      user: typed.user || field("user"),
      port: port ? Number(port) : null,
    };
    const rest = props.servers.some(({ id }) => id === server.id)
      ? props.servers.map((item) => (item.id === server.id ? server : item))
      : [...props.servers, server];
    if (await store(rest)) setDraft(undefined);
  }

  return (
    <Dialog
      title="Connect to a server"
      onDismiss={props.onDismiss}
      initialFocus={() => search}
    >
      <Show
        when={draft()}
        keyed
        fallback={
          <div class="flex min-w-0 flex-col gap-3">
            <Show when={all().length}>
              <Input
                ref={(element: HTMLInputElement) => {
                  search = element;
                }}
                aria-label="Find a server"
                placeholder="Find a server…"
                value={query()}
                onInput={(event) => setQuery(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" || event.isComposing) return;
                  event.preventDefault();
                  connect(shown()[0]);
                }}
              />
            </Show>
            <ul class="-mx-1 flex max-h-[50vh] flex-col overflow-y-auto">
              <For each={shown()}>
                {(target) => (
                  <EntryRow
                    name={target.name}
                    detail={target.detail}
                    note={target.own ? undefined : "ssh config"}
                    onSelect={() => connect(target)}
                    onEdit={
                      target.own &&
                      (() =>
                        edit({
                          id: target.own?.id ?? "",
                          server: target.own,
                        }))
                    }
                    onDelete={
                      target.own &&
                      (() => {
                        if (target.own) void remove(target.own);
                      })
                    }
                  />
                )}
              </For>
            </ul>
            <Show when={configured() && !shown().length}>
              <p class="text-sm text-muted-foreground">
                {all().length
                  ? "No server with that name."
                  : "Add a server here. The ones in your ssh config file show up by themselves."}
              </p>
            </Show>
            <Show when={removed()}>
              {(last) => (
                <Removed
                  name={last().item.name}
                  onUndo={() => void restore(last())}
                />
              )}
            </Show>
            <p role="alert" class="text-xs text-destructive empty:hidden">
              {error()}
            </p>
            <div class="flex justify-end">
              <Button
                variant={all().length ? "outline" : "default"}
                onClick={() => edit({ id: crypto.randomUUID() })}
              >
                Add server
              </Button>
            </div>
          </div>
        }
      >
        {({ server }) => (
          <form class="flex flex-col gap-3" onSubmit={save}>
            <Field
              name="host"
              label="Address"
              placeholder="user@server.example.com"
              value={server?.host}
              focus
            />
            <Field
              name="name"
              label="Name"
              placeholder="Same as the address"
              value={server?.name}
            />
            <div class="grid grid-cols-[1fr_7rem] gap-3">
              <Field
                name="user"
                label="User"
                placeholder="Optional"
                value={server?.user}
              />
              <Field
                name="port"
                label="Port"
                placeholder="22"
                value={server?.port ?? undefined}
              />
            </div>
            <p class="text-xs text-muted-foreground">
              Warp_Alt never asks for or stores passwords. ssh asks in the
              terminal, or uses your keys.
            </p>
            <p role="alert" class="text-xs text-destructive empty:hidden">
              {error()}
            </p>
            <div class="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setError("");
                  setDraft(undefined);
                }}
              >
                Back
              </Button>
              <Button type="submit">Save</Button>
            </div>
          </form>
        )}
      </Show>
    </Dialog>
  );
}

function Field(props: {
  name: string;
  label: string;
  placeholder: string;
  value?: string | number;
  focus?: boolean;
}) {
  const id = createUniqueId();
  let input!: HTMLInputElement;
  onSettled(() => {
    if (props.focus) input.focus();
  });
  return (
    <div class="flex min-w-0 flex-col gap-1.5">
      <label for={id} class="text-xs text-muted-foreground">
        {props.label}
      </label>
      <Input
        id={id}
        ref={input}
        name={props.name}
        placeholder={props.placeholder}
        value={props.value ?? ""}
        inputmode={props.name === "port" ? "numeric" : undefined}
        spellcheck={false}
        autocomplete="off"
      />
    </div>
  );
}
