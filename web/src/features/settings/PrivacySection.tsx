import { FactRow, SectionHeader, SettingGroup } from "./form";
import { ToggleRow } from "./preferences/controls";

export function PrivacySection() {
  return (
    <div class="flex flex-col gap-6">
      <SectionHeader
        title="Privacy"
        description="No account and no telemetry."
      />
      <SettingGroup title="Sessions">
        <ToggleRow field="showExternalSessions" />
        <FactRow
          setting="privacy.reads"
          description="Title, folder, branch and time of each session, while the Agents list is open. It stays on this computer."
        />
      </SettingGroup>
      <SettingGroup title="Network">
        <FactRow
          setting="privacy.network"
          description="Warp_Alt itself sends nothing. Agents talk to their own services."
        />
      </SettingGroup>
    </div>
  );
}
