import type { SshHost, SshServer, WorkspaceEnv } from "@/core/commands";

export type Target = {
  key: string;
  name: string;
  /** What `ssh` gets. A name of the configuration needs nothing else. */
  host: string;
  user?: string | null;
  port?: number | null;
  detail: string;
  /** Added in Warp_Alt, so it can be changed here. */
  own?: SshServer;
};

const address = (host: string, user?: string | null, port?: number | null) =>
  `${user ? `${user}@` : ""}${host}${port && port !== 22 ? `:${port}` : ""}`;

export function targets(
  own: readonly SshServer[],
  configured: readonly SshHost[],
): Target[] {
  return [
    ...own.map((server) => ({
      key: `own:${server.id}`,
      name: server.name,
      host: server.host,
      user: server.user,
      port: server.port,
      detail: address(server.host, server.user, server.port),
      own: server,
    })),
    ...configured.map(({ alias, hostName, user, port }) => ({
      key: `config:${alias}`,
      name: alias,
      host: alias,
      detail: address(hostName ?? alias, user, port),
    })),
  ];
}

/**
 * The engine lets only letters, numbers, dots and dashes through, so no shell
 * needs quotes here. In WSL the keys and names of Windows are the ones listed.
 */
export function sshCommand(
  target: Pick<Target, "host" | "user" | "port">,
  env?: WorkspaceEnv | null,
): string {
  return [
    env?.kind === "wsl" ? "ssh.exe" : "ssh",
    ...(target.port ? ["-p", String(target.port)] : []),
    target.user ? `${target.user}@${target.host}` : target.host,
  ].join(" ");
}

/** Takes `user@host:port` in the address, as people paste it. */
export function readAddress(text: string): {
  host: string;
  user?: string;
  port?: string;
} {
  const match =
    /^(?:ssh\s+)?(?:([^@\s]+)@)?([^:\s]+|\[[^\]]+\])(?::(\d+))?$/.exec(
      text.trim(),
    );
  if (!match) return { host: text.trim() };
  const [, user, host, port] = match;
  return { host: host.replace(/^\[|\]$/g, ""), user, port };
}
