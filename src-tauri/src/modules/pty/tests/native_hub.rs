use super::*;

fn register_native(harness: &mut Harness, class: PresentationClass) -> Arc<OutputQueue> {
    let queue = Arc::new(OutputQueue::new(None));
    queue.enable_native();
    harness.core.apply(
        Command::Register {
            id: 1,
            label: harness.label(),
            queue: queue.clone(),
            class,
        },
        harness.now,
    );
    queue
}

#[test]
fn a_lost_final_native_response_recovers_at_a_reset_boundary_without_new_shell_output() {
    let mut harness = Harness::new();
    let token = harness.open();
    let queue = register_native(&mut harness, PresentationClass::Focused);
    harness.attach(token, &[1]);
    assert_eq!(
        harness.frames(),
        [(1, "reset@0".into()), (1, "dirty".into())]
    );
    let first = queue.begin_native_capture(false, harness.now).unwrap();
    assert!(first.full);
    // The webview repolls before the encoder has finished the requested frame.
    harness.poll(token, &[]);
    assert!(harness.frames().is_empty());
    assert!(queue
        .commit_native(first, vec![1; 20], harness.now)
        .is_some());
    harness.step();
    assert_eq!(harness.frames(), [(1, "native@0+20".into())]);
    harness.poll(token, &[]);
    assert!(harness.frames().is_empty());

    queue.finish_reading();
    queue.begin_exit(Duration::from_secs(30));
    queue.set_exit_code(0);
    harness.step();
    assert_eq!(harness.frames(), [(1, "sync".into())]);
    let refresh = queue.begin_native_capture(true, harness.now).unwrap();
    assert!(refresh.full);
    assert!(queue
        .commit_native(refresh, vec![2; 16], harness.now)
        .is_some());
    assert_eq!(queue.acknowledge(17), Ok(false), "stale ACK is retired");
    harness.poll(token, &[]);
    assert_eq!(
        harness.frames(),
        [(1, "reset@20".into()), (1, "native@20+16".into())]
    );
    harness.poll(token, &[ack(1, 36)]);
    assert_eq!(harness.frames(), [(1, "exit 0".into())]);
}

#[test]
fn native_output_coalesces_on_the_same_deadlines_as_adapted_output() {
    use crate::modules::pty::presentation::{
        INTERACTIVE_COALESCE, SUSTAINED_COALESCE, VISIBLE_COALESCE,
    };

    for (class, first, steady) in [
        (
            PresentationClass::Focused,
            INTERACTIVE_COALESCE,
            SUSTAINED_COALESCE,
        ),
        (
            PresentationClass::Visible,
            VISIBLE_COALESCE,
            VISIBLE_COALESCE,
        ),
    ] {
        let mut native = Harness::new();
        let native_token = native.open();
        let native_queue = register_native(&mut native, class);
        native.attach(native_token, &[1]);
        native.frames();
        // Clear initialization without affecting the last-send timestamp.
        let initial = native_queue
            .begin_native_capture(false, native.now)
            .unwrap();
        native_queue
            .commit_native(initial, Vec::new(), native.now)
            .unwrap();

        let mut adapted = Harness::new();
        let adapted_token = adapted.open();
        let queue = adapted.register(1, class);
        adapted.attach(adapted_token, &[1]);
        let mut acked = 0;
        for (index, interval) in std::iter::once(first)
            .chain(std::iter::repeat_n(steady, 24))
            .enumerate()
        {
            native_queue.dirty_native_output(native.now, 4);
            adapted.push(&queue, b"data");
            native.poll(native_token, &[ack(1, acked)]);
            adapted.step();
            let early = interval - Duration::from_micros(1);
            native.advance(early);
            adapted.advance(early);
            assert!(native.frames().is_empty());
            assert!(adapted.frames().is_empty());
            native.advance(Duration::from_micros(1));
            adapted.advance(Duration::from_micros(1));
            assert_eq!(native.frames(), [(1, "dirty".into())]);
            assert_eq!(adapted.frames(), [(1, format!("data@{acked}+4"))]);

            let ticket = native_queue
                .begin_native_capture(false, native.now)
                .unwrap();
            native_queue
                .commit_native(ticket, vec![0; 4], native.now)
                .unwrap();
            native.poll(native_token, &[]);
            assert_eq!(native.frames(), [(1, format!("native@{acked}+4"))]);
            acked += 4;
            adapted.poll(adapted_token, &[ack(1, acked)]);
            assert!(adapted.frames().is_empty());
            assert_eq!(acked, (index as u64 + 1) * 4);
        }
    }
}

#[test]
fn native_agent_replay_matches_adapted_coalescing() {
    fn replay(native: bool) -> (usize, usize, usize) {
        let mut h = Harness::new();
        let token = h.open();
        let class = PresentationClass::Focused;
        let queue = if native {
            register_native(&mut h, class)
        } else {
            h.register(1, class)
        };
        h.attach(token, &[1]);
        if native {
            h.frames(); // The initial show is outside the streaming measurement.
            let first = queue.begin_native_capture(false, h.now).unwrap();
            queue.commit_native(first, Vec::new(), h.now).unwrap();
            h.poll(token, &[]);
        }

        let (mut payloads, mut notices, mut syncs) = (0, 0, 0);
        let mut received = 0;
        let mut dirty = false;
        for ms in 1..=10_040 {
            h.now += Duration::from_millis(1);
            for period in [50, 80] {
                if ms <= 10_000 && ms % period == 0 {
                    if native {
                        queue.dirty_native_output(h.now, 6);
                    } else {
                        h.push(&queue, b"redraw");
                    }
                }
            }
            h.step();
            loop {
                let frames = h.frames();
                if frames.is_empty() {
                    break;
                }
                let end = queue.summary().sent;
                // The real webview issues its next poll before decoding the response.
                h.poll(token, &[ack(1, received)]);
                for (_, frame) in frames {
                    match frame.as_str() {
                        "dirty" => {
                            dirty = true;
                            notices += 1;
                        }
                        "sync" => {
                            h.request(Endpoint::Ack, token, &[ack(1, received)]);
                            syncs += 1;
                        }
                        _ => {
                            assert!(frame.starts_with("native@") || frame.starts_with("data@"));
                            received = end;
                            payloads += 1;
                        }
                    }
                }
                if dirty {
                    let ticket = queue.begin_native_capture(false, h.now).unwrap();
                    queue.commit_native(ticket, vec![0; 42], h.now).unwrap();
                    dirty = false;
                }
                h.step();
            }
        }
        (payloads, notices, syncs)
    }
    let adapted = replay(false);
    let native = replay(true);
    eprintln!("10s hub replay (payloads, notices, syncs) adapted={adapted:?} native={native:?}");
    assert_eq!(adapted, (250, 0, 0));
    assert_eq!(native, (250, 250, 0));
}

#[test]
fn occlusion_discards_pending_native_chunks_and_show_requests_a_single_full_frame() {
    let mut harness = Harness::new();
    let token = harness.open();
    let queue = register_native(&mut harness, PresentationClass::Focused);
    harness.attach(token, &[1]);
    harness.frames();
    let ticket = queue.begin_native_capture(false, harness.now).unwrap();
    assert!(queue
        .commit_native(ticket, vec![0; PER_PTY_RESPONSE_BYTES + 16], harness.now)
        .is_some());
    harness.poll(token, &[]);
    assert!(queue.summary().pending_len > 0);
    let sent = queue.summary().sent;
    harness.frames();

    harness.core.apply(
        Command::WindowHidden {
            label: harness.label(),
            hidden: true,
        },
        harness.now,
    );
    queue.dirty_native(harness.now);
    harness.poll(token, &[]);
    assert!(harness.frames().is_empty());
    assert!(queue.begin_native_capture(true, harness.now).is_none());
    assert_eq!(queue.summary().pending_len, 0);
    assert_eq!(queue.summary().in_flight_bytes, 0);
    harness.core.apply(
        Command::WindowHidden {
            label: harness.label(),
            hidden: false,
        },
        harness.now,
    );
    harness.step();
    assert_eq!(
        harness.frames(),
        [(1, format!("reset@{sent}")), (1, "dirty".into())]
    );
    harness.poll(token, &[]);
    assert!(harness.frames().is_empty());
    let ticket = queue.begin_native_capture(false, harness.now).unwrap();
    assert!(ticket.full);
    assert!(queue
        .commit_native(ticket, vec![1; 16], harness.now)
        .is_some());
    harness.step();
    assert_eq!(harness.frames(), [(1, format!("native@{sent}+16"))]);
}

/// Draws `size` bytes for every capture, as the terminal's model would.
fn draw_directly(queue: &Arc<OutputQueue>, now: Instant, size: usize) {
    let target = Arc::downgrade(queue);
    queue.set_native_capture(move || {
        let queue = target.upgrade().unwrap();
        // The harness has its own clock, which runs ahead of the real one.
        let now = now + Duration::from_secs(60);
        if let Some(ticket) = queue.begin_native_capture(false, now) {
            queue.commit_native(ticket, vec![7; size], now);
        }
    });
}

#[test]
fn a_terminal_that_can_draw_answers_the_poll_with_the_frame_itself() {
    let mut harness = Harness::new();
    let token = harness.open();
    let queue = register_native(&mut harness, PresentationClass::Focused);
    draw_directly(&queue, harness.now, 20);
    harness.attach(token, &[1]);
    assert_eq!(
        harness.frames(),
        [(1, "reset@0".into()), (1, "native@0+20".into())]
    );
    // Output that comes while no poll is held waits, and is drawn once.
    harness.advance(Duration::from_millis(100));
    queue.dirty_native_output(harness.now, 4);
    queue.dirty_native_output(harness.now, 4);
    harness.step();
    assert!(harness.frames().is_empty());
    harness.advance(INTERACTIVE_COALESCE);
    harness.poll(token, &[ack(1, 20)]);
    assert_eq!(harness.frames(), [(1, "native@20+20".into())]);
}

#[test]
fn the_answer_to_a_key_is_not_paced_but_a_stream_after_it_is() {
    let mut harness = Harness::new();
    let token = harness.open();
    let queue = register_native(&mut harness, PresentationClass::Focused);
    draw_directly(&queue, harness.now, 8);
    harness.attach(token, &[1]);
    harness.frames();
    let mut offset = 8;
    harness.advance(Duration::from_millis(100));
    queue.expect_echo();
    // Hide the cursor, write the text, show the cursor.
    for _ in 0..3 {
        harness.poll(token, &[ack(1, offset)]);
        queue.dirty_native_output(harness.now, 4);
        harness.advance(INTERACTIVE_COALESCE);
        assert_eq!(harness.frames(), [(1, format!("native@{offset}+8"))]);
        offset += 8;
    }
    harness.poll(token, &[ack(1, offset)]);
    queue.dirty_native_output(harness.now, 4);
    harness.advance(SUSTAINED_COALESCE - Duration::from_micros(1));
    assert!(harness.frames().is_empty());
    harness.advance(Duration::from_micros(1));
    assert_eq!(harness.frames(), [(1, format!("native@{offset}+8"))]);
}

#[test]
fn output_without_a_pause_settles_at_thirty_frames_and_a_key_still_shows_at_once() {
    let mut harness = Harness::new();
    let token = harness.open();
    let queue = register_native(&mut harness, PresentationClass::Focused);
    draw_directly(&queue, harness.now, 8);
    harness.attach(token, &[1]);
    let mut acked = 0;
    let mut frames_in = |harness: &mut Harness, millis: u32| {
        let mut frames = 0;
        for _ in 0..millis {
            queue.dirty_native_output(harness.now, 40);
            harness.advance(Duration::from_millis(1));
            if !harness.frames().is_empty() {
                frames += 1;
                acked += 8;
                harness.poll(token, &[ack(1, acked)]);
            }
        }
        frames
    };
    let first = frames_in(&mut harness, 1000);
    assert!((50..=63).contains(&first), "{first}");
    let steady = frames_in(&mut harness, 1000);
    assert!((29..=31).contains(&steady), "{steady}");
    queue.expect_echo();
    assert!(frames_in(&mut harness, 5) >= 1);
    // After a pause it starts over.
    harness.advance(Duration::from_millis(500));
    let again = frames_in(&mut harness, 500);
    assert!(again >= 25, "{again}");
}

#[test]
fn a_letter_comes_in_one_frame_when_the_shell_hides_the_cursor_first() {
    let mut harness = Harness::new();
    let token = harness.open();
    let queue = register_native(&mut harness, PresentationClass::Focused);
    draw_directly(&queue, harness.now, 8);
    harness.attach(token, &[1]);
    harness.frames();
    harness.poll(token, &[ack(1, 8)]);
    harness.advance(Duration::from_millis(100));

    queue.expect_echo();
    queue.native_cursor(Some(harness.now));
    queue.dirty_native_output(harness.now, 9);
    harness.advance(Duration::from_millis(9));
    assert!(harness.frames().is_empty());
    queue.native_cursor(None);
    queue.dirty_native_output(harness.now, 30);
    harness.step();
    assert_eq!(harness.frames(), [(1, "native@8+8".into())]);

    // A program that never shows it again waits once, and only once.
    harness.poll(token, &[ack(1, 16)]);
    harness.advance(Duration::from_millis(100));
    let hidden = Some(harness.now);
    queue.native_cursor(hidden);
    queue.dirty_native_output(harness.now, 9);
    harness.advance(SUSTAINED_COALESCE - Duration::from_micros(1));
    assert!(harness.frames().is_empty());
    harness.advance(Duration::from_micros(1));
    assert_eq!(harness.frames(), [(1, "native@16+8".into())]);
    harness.poll(token, &[ack(1, 24)]);
    harness.advance(Duration::from_millis(100));
    queue.native_cursor(hidden);
    queue.dirty_native_output(harness.now, 9);
    harness.advance(INTERACTIVE_COALESCE);
    assert_eq!(harness.frames(), [(1, "native@24+8".into())]);
}

#[test]
fn hiding_the_cursor_again_and_again_does_not_hold_a_frame_for_longer() {
    let mut harness = Harness::new();
    let token = harness.open();
    let queue = register_native(&mut harness, PresentationClass::Focused);
    draw_directly(&queue, harness.now, 8);
    harness.attach(token, &[1]);
    harness.frames();
    harness.poll(token, &[ack(1, 8)]);
    harness.advance(Duration::from_millis(100));
    for _ in 0..16 {
        assert!(harness.frames().is_empty());
        queue.native_cursor(None);
        queue.dirty_native_output(harness.now, 9);
        queue.native_cursor(Some(harness.now));
        harness.advance(Duration::from_millis(1));
    }
    assert_eq!(harness.frames(), [(1, "native@8+8".into())]);
}
