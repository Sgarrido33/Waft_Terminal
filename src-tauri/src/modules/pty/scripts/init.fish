# waft-shell-integration (fish)
# Emits OSC 7 (cwd) + OSC 133 A/B/C/D so the host tracks cwd and prompt
# boundaries without re-parsing the prompt. fish 4.0+ writes its own OSC 133
# A/B (the `mark-prompt` feature); Waft disables it at spawn via
# fish_features=no-mark-prompt so these markers aren't emitted twice.

# Installed into conf.d, which every fish session sources; only Waft-spawned
# shells (WAFT_TERMINAL=1) may get their prompt wrapped.
if not set -q WAFT_TERMINAL
    exit 0
end
if set -q __WAFT_HOOKS_LOADED
    exit 0
end
set -g __WAFT_HOOKS_LOADED 1

if set -q WAFT_CLI; and test -x "$WAFT_CLI"
    function waft
        command "$WAFT_CLI" $argv
    end
end

# Waft is a clean terminal; drop fish's default startup greeting. A user who
# sets their own in config.fish (sourced after this) keeps it.
function fish_greeting
end

set -g __WAFT_HOST (uname -n 2>/dev/null; or echo localhost)

# URL-encode a path keeping `/` intact so it stays valid inside file://.
function __waft_urlencode_path
    string escape --style=url -- $argv[1]
end

function __waft_restore_status
    return $argv[1]
end

function __waft_capture_user_prompt
    if not functions -q fish_prompt
        return
    end
    if functions fish_prompt | string match -q '*__waft_user_prompt*'
        return
    end
    functions -e __waft_user_prompt 2>/dev/null
    functions -c fish_prompt __waft_user_prompt
end

# Wrapped so `fish -C __waft_install_prompt` can re-run it AFTER config.fish,
# where a framework prompt (starship etc.) would otherwise override fish_prompt
# and drop our markers.
function __waft_install_prompt
    # ponytail: cover Conda's named wrapper; generalize if another prompt
    # framework preserves Waft indirectly.
    if not set -q WAFT_BLOCKS
        and functions -q __fish_prompt_orig
        and functions fish_prompt | string match -q '*__fish_prompt_orig*'
        and functions __fish_prompt_orig | string match -q '*__waft_user_prompt*'
        return
    end
    __waft_capture_user_prompt
    if set -q WAFT_BLOCKS
        function fish_right_prompt
        end
        function fish_greeting
        end
    end
    function fish_prompt
        set -l __waft_status $status
        printf '\e]133;D;%d\e\\' $__waft_status
        printf '\e]7;file://%s%s\e\\' "$__WAFT_HOST" (__waft_urlencode_path "$PWD")
        printf '\e]133;A\e\\'
        # Block mode: host renders its own input bar, so suppress the shell prompt
        # (B marker only) and reserve header/gap rows, mirroring zsh.
        if set -q WAFT_BLOCKS
            if set -q __waft_block_seen
                printf '\n\n'
            else
                printf '\n'
            end
            printf '\e]133;B\e\\'
            return
        end
        if functions -q __waft_user_prompt
            __waft_restore_status $__waft_status
            __waft_user_prompt
        else
            printf '%s > ' (prompt_pwd)
        end
        printf '\e]133;B\e\\'
    end
end
__waft_install_prompt

function __waft_preexec --on-event fish_preexec
    set -g __waft_block_seen 1
    set -l cmd (string replace -ra '[\x00-\x1f\x7f]' ' ' -- "$argv")
    printf '\e]133;C;%s\e\\' (string sub -l 256 -- "$cmd")
end
