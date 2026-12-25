//! Keeps the computer from going to sleep by itself while agents work. The
//! screen may still turn off, and closing the lid still sleeps.

use std::time::Duration;

use tauri::{AppHandle, Manager};
use terax_state::agents::reducer::Agent;
use terax_state::settings::KeepAwake;
use terax_state::settings_store::SettingsStore;
use terax_state::workspace::close::LossKind;

use super::{agent_state, workspace_state::losses::busy};

/// Computers wait minutes before they sleep, so looking this often is enough.
const LOOK_EVERY: Duration = Duration::from_secs(20);
/// A question nobody answers must not keep the computer on all night.
const ANSWER_MS: u64 = 60 * 60 * 1000;

pub(crate) fn start(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let mut request = power::Request::new();
        let mut ticks = tokio::time::interval(LOOK_EVERY);
        ticks.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
        loop {
            ticks.tick().await;
            let mode = app
                .state::<SettingsStore>()
                .read_settings(|settings| settings.keep_awake);
            let on = mode != KeepAwake::Never && {
                let (agents, _) = agent_state::open_agents(&app);
                let agents: Vec<_> = agents.iter().map(|(_, agent, _)| agent).collect();
                needed(mode, &agents, agent_state::now_ms())
            };
            request.set(on);
        }
    });
}

fn needed(mode: KeepAwake, agents: &[&Agent], now: u64) -> bool {
    match mode {
        KeepAwake::Never => false,
        KeepAwake::Open => !agents.is_empty(),
        KeepAwake::Working => agents.iter().any(|agent| match busy(agent) {
            Some(LossKind::Working) => true,
            Some(_) => now.saturating_sub(agent.state_since) < ANSWER_MS,
            None => false,
        }),
    }
}

#[cfg(windows)]
mod power {
    use windows_sys::Win32::Foundation::{CloseHandle, HANDLE, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::System::Power::{
        PowerClearRequest, PowerCreateRequest, PowerRequestSystemRequired, PowerSetRequest,
    };
    use windows_sys::Win32::System::SystemServices::POWER_REQUEST_CONTEXT_VERSION;
    use windows_sys::Win32::System::Threading::{
        POWER_REQUEST_CONTEXT_SIMPLE_STRING, REASON_CONTEXT, REASON_CONTEXT_0,
    };

    /// `powercfg /requests` lists it with its reason. It ends with the process.
    pub struct Request(Option<Handle>);

    struct Handle(HANDLE);
    // A power request belongs to the process, not to the thread that made it.
    unsafe impl Send for Handle {}

    impl Drop for Handle {
        fn drop(&mut self) {
            unsafe {
                PowerClearRequest(self.0, PowerRequestSystemRequired);
                CloseHandle(self.0);
            }
        }
    }

    impl Request {
        pub fn new() -> Self {
            Self(None)
        }

        pub fn set(&mut self, on: bool) {
            if on == self.0.is_some() {
                return;
            }
            self.0 = on.then(open).flatten();
        }

        #[cfg(test)]
        pub fn held(&self) -> bool {
            self.0.is_some()
        }
    }

    fn open() -> Option<Handle> {
        let mut reason: Vec<u16> = "Warp_Alt: an agent is working\0".encode_utf16().collect();
        let context = REASON_CONTEXT {
            Version: POWER_REQUEST_CONTEXT_VERSION,
            Flags: POWER_REQUEST_CONTEXT_SIMPLE_STRING,
            Reason: REASON_CONTEXT_0 {
                SimpleReasonString: reason.as_mut_ptr(),
            },
        };
        // Windows copies the reason, so it only has to outlive the call.
        let handle = unsafe { PowerCreateRequest(&context) };
        if handle.is_null() || handle == INVALID_HANDLE_VALUE {
            log::warn!(
                "Could not keep the computer awake: {}",
                std::io::Error::last_os_error()
            );
            return None;
        }
        let handle = Handle(handle);
        if unsafe { PowerSetRequest(handle.0, PowerRequestSystemRequired) } == 0 {
            log::warn!(
                "Could not keep the computer awake: {}",
                std::io::Error::last_os_error()
            );
            return None;
        }
        Some(handle)
    }
}

#[cfg(not(windows))]
mod power {
    pub struct Request;

    impl Request {
        pub fn new() -> Self {
            Self
        }

        pub fn set(&mut self, _on: bool) {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use terax_state::agents::reducer::{
        reduce_agent, AgentState, ModelEvent, SignalKind, WaitingReason,
    };

    fn agent(state: AgentState, since: u64) -> Agent {
        let started = ModelEvent::Signal {
            id: 1,
            kind: SignalKind::Started,
            agent: Some("claude"),
            at: since,
        };
        let mut agent = None;
        reduce_agent(&mut agent, started);
        let mut agent = agent.unwrap();
        agent.state = state;
        agent.state_since = since;
        agent
    }

    #[test]
    fn only_work_and_a_fresh_question_keep_it_awake() {
        let now = 10 * ANSWER_MS;
        let working = agent(AgentState::Working, 0);
        let asks = agent(AgentState::NeedsApproval, now - ANSWER_MS / 2);
        let forgotten = agent(AgentState::NeedsApproval, now - ANSWER_MS);
        let mut idle = agent(AgentState::NeedsInput, now);
        idle.waiting_reason = Some(WaitingReason::Idle);
        for (agents, on) in [
            (vec![&working], true),
            (vec![&asks], true),
            (vec![&forgotten], false),
            (vec![&idle], false),
            (vec![&idle, &forgotten, &working], true),
            (vec![], false),
        ] {
            assert_eq!(needed(KeepAwake::Working, &agents, now), on);
            assert!(!needed(KeepAwake::Never, &agents, now));
            assert_eq!(needed(KeepAwake::Open, &agents, now), !agents.is_empty());
        }
    }

    #[cfg(windows)]
    #[test]
    fn windows_takes_the_request_and_gives_it_back() {
        let mut request = power::Request::new();
        for on in [true, true, false, true, false] {
            request.set(on);
            assert_eq!(request.held(), on);
        }
    }
}
