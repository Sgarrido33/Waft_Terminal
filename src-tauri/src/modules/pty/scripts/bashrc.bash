# waft-shell-integration (bashrc)
#
# Differences vs zsh integration:
# - We emulate login-shell init manually (/etc/profile, profile files) because
#   bash ignores --rcfile when started with -l.
# - Pre-exec marker uses PS0 (bash 4.4+). On older bash (macOS default 3.2) we
#   skip it — a fragile DEBUG-trap alternative would clobber the user's own
#   traps and interact badly with debuggers.

if [ -z "${__WAFT_HOOKS_LOADED-}" ]; then
  __WAFT_HOOKS_LOADED=1

  [ -f /etc/profile ] && source /etc/profile
  [ -f /etc/bashrc ] && source /etc/bashrc
  if [ -f "$HOME/.bash_profile" ]; then
    source "$HOME/.bash_profile"
  elif [ -f "$HOME/.bash_login" ]; then
    source "$HOME/.bash_login"
  elif [ -f "$HOME/.profile" ]; then
    source "$HOME/.profile"
  fi
  # .bashrc may have been sourced already by .bash_profile; sourcing again is
  # safe for idempotent rc files (the common case). If yours has side effects
  # on reload, guard with a flag.
  [ -f "$HOME/.bashrc" ] && source "$HOME/.bashrc"

  _waft_prompt_end='\[\e]133;B\e\\\]'
  if [ "${BASH_VERSINFO[0]:-0}" -lt 4 ] \
     || { [ "${BASH_VERSINFO[0]:-0}" -eq 4 ] && [ "${BASH_VERSINFO[1]:-0}" -lt 4 ]; }; then
    unset WAFT_BLOCKS
    _waft_prompt_end='\[\e]133;B;terax_blocks=0\e\\\]'
  fi

  if [ -n "${WAFT_CLI-}" ] && [ -x "${WAFT_CLI-}" ]; then
    waft() {
      command "$WAFT_CLI" "$@"
    }
  fi

  # URL-encodes $1 into REPLY; no command substitution, a fork per prompt is
  # pure latency.
  _waft_urlencode() {
    local LC_ALL=C s="$1" i c
    REPLY=
    for (( i=0; i<${#s}; i++ )); do
      c="${s:i:1}"
      case "$c" in
        [a-zA-Z0-9/._~-]) REPLY+="$c" ;;
        *) printf -v c '%%%02X' "'$c"; REPLY+="$c" ;;
      esac
    done
  }

  # Reports the prompt for the command status in $1, without a fork per prompt.
  _waft_report() {
    local _waft_cwd="$PWD" REPLY
    _waft_line= _waft_text= _waft_cut=
    printf '\e]133;D;%s\e\\' "$1"
    # Windows does not know the folders of Git Bash itself, such as /tmp. Asking
    # for the real name is one fork, so it is kept until the folder changes.
    case "${OSTYPE-}:$_waft_cwd" in
      msys:/[a-zA-Z]|msys:/[a-zA-Z]/*|msys://*) ;;
      msys:*)
        if [ "$_waft_cwd" != "${_waft_own_cwd-}" ]; then
          _waft_own_cwd="$_waft_cwd"
          _waft_real_cwd="$(builtin pwd -W 2>/dev/null)" || _waft_real_cwd=
        fi
        case "$_waft_real_cwd" in [a-zA-Z]:*) _waft_cwd="/$_waft_real_cwd" ;; esac
        ;;
    esac
    case "$_waft_cwd" in
      *[!a-zA-Z0-9/._~-]*) _waft_urlencode "$_waft_cwd"; _waft_cwd="$REPLY" ;;
    esac
    printf '\e]7;file://%s%s\e\\' "${HOSTNAME:-localhost}" "$_waft_cwd"
    printf '\e]133;A\e\\'
  }

  # Returns the status it was called with, so the PROMPT_COMMAND entries after
  # it (starship, direnv, ...) still see the user's `$?`.
  _waft_precmd() {
    local _waft_ret=$?
    _waft_report "$_waft_ret"
    return "$_waft_ret"
  }

  # Runs last in PROMPT_COMMAND, after every prompt framework (starship, ...)
  # rebuilt PS1: the prompt end goes after the prompt text, and in block mode
  # the shell prompt is suppressed for the host's input bar. Appended again
  # whenever a framework dropped it; forks nothing.
  _waft_finish_prompt() {
    local _waft_ret=$?
    if [ -n "${WAFT_BLOCKS-}" ]; then
      # Host renders its own input bar: suppress the shell prompt (B marker
      # only) and reserve header/gap rows, mirroring the zsh integration.
      if [ -n "${_waft_block_seen-}" ]; then
        PS1='\n\n\[\e]133;B\e\\\]'
      else
        PS1='\n\[\e]133;B\e\\\]'
      fi
    else
      case "${PS1-}" in
        *']133;B'*) ;;
        *) PS1="${PS1-}${_waft_prompt_end}" ;;
      esac
    fi
    return "$_waft_ret"
  }

  # bash 5.1 runs every element of an array PROMPT_COMMAND; older versions run
  # only element 0, where the array has to be treated as one command string.
  _waft_pc_runs_arrays() {
    [ "${BASH_VERSINFO[0]:-0}" -gt 5 ] \
      || { [ "${BASH_VERSINFO[0]:-0}" -eq 5 ] && [ "${BASH_VERSINFO[1]:-0}" -ge 1 ]; }
  }

  # Bash versions that execute all entries also expose variable attributes
  # without a fork. Testing index 1 misses empty, single and sparse arrays.
  _waft_pc_is_array() {
    if _waft_pc_runs_arrays; then
      # Attribute expansion on an unset array trips nounset; restore options
      # automatically when this function returns.
      local -
      set +u
      [[ ${PROMPT_COMMAND@a} == *a* ]]
    else
      [ -n "${PROMPT_COMMAND[1]+set}" ]
    fi
  }

  # Puts _waft_finish_prompt last in PROMPT_COMMAND, once. Called again by the
  # ble.sh hook, which restores a PROMPT_COMMAND that never saw it.
  _waft_pc_finish_last() {
    case "${PROMPT_COMMAND[*]-}" in *_waft_finish_prompt*) return 0 ;; esac
    if _waft_pc_is_array; then
      if _waft_pc_runs_arrays; then
        PROMPT_COMMAND+=(_waft_finish_prompt)
      else
        PROMPT_COMMAND[0]="${PROMPT_COMMAND[0]-}"$'\n'"_waft_finish_prompt"
      fi
    else
      PROMPT_COMMAND="${PROMPT_COMMAND:+$PROMPT_COMMAND$'\n'}_waft_finish_prompt"
    fi
  }

  # ble.sh runs this from its own PRECMD hook list (see below). When a
  # PROMPT_COMMAND that still names _waft_precmd is going to run anyway, as it
  # does for a ble.sh that attaches from the prompt, this only makes sure the
  # prompt end still runs last, so the prompt is never reported twice.
  _waft_ble_precmd() {
    local _waft_ret=$?
    case "${PROMPT_COMMAND[*]-}" in
      *_waft_precmd*) ;;
      *) _waft_report "$_waft_ret" ;;
    esac
    _waft_pc_finish_last
    return "$_waft_ret"
  }

  if _waft_pc_is_array; then
    if _waft_pc_runs_arrays; then
      _waft_has_precmd=
      for _waft_command in "${PROMPT_COMMAND[@]}"; do
        # A prompt framework may wrap our old scalar in one array entry.
        case "$_waft_command" in
          _waft_precmd|'_waft_precmd;'*|_waft_precmd$'\n'*)
            _waft_has_precmd=1
            break
            ;;
        esac
      done
      if [ -z "$_waft_has_precmd" ]; then
        PROMPT_COMMAND=(_waft_precmd "${PROMPT_COMMAND[@]}")
      fi
      unset _waft_has_precmd _waft_command
    else
      case "${PROMPT_COMMAND[0]-}" in
        *_waft_precmd*) ;;
        *) PROMPT_COMMAND[0]="_waft_precmd${PROMPT_COMMAND[0]:+;${PROMPT_COMMAND[0]}}" ;;
      esac
    fi
  else
    case "${PROMPT_COMMAND:-}" in
      *_waft_precmd*) ;;
      *) PROMPT_COMMAND="_waft_precmd${PROMPT_COMMAND:+;$PROMPT_COMMAND}" ;;
    esac
  fi
  _waft_pc_finish_last

  # An attached ble.sh keeps its own copy of PROMPT_COMMAND, restores it before
  # every prompt and drops what was added behind its back, so the hook above
  # is never called and the host sees one OSC 7 at startup and nothing after.
  # Its own hook list survives that; `!=` adds an entry only once.
  if [ -n "${BLE_VERSION-}" ] && declare -F blehook >/dev/null 2>&1; then
    blehook PRECMD!=_waft_ble_precmd 2>/dev/null \
      || blehook PRECMD+=_waft_ble_precmd 2>/dev/null
  fi

  # Pre-exec marker via PS0 (bash 4.4+). PS0 is expanded just before a command
  # runs — cleaner than a DEBUG trap, which would clobber user traps and fire
  # on every command including inside PROMPT_COMMAND.
  if [ "${BASH_VERSINFO[0]:-0}" -gt 4 ] \
     || { [ "${BASH_VERSINFO[0]:-0}" -eq 4 ] && [ "${BASH_VERSINFO[1]:-0}" -ge 4 ]; }; then
    # The command line tells the host which agent starts. Bash keeps it only in
    # its history, and reading that is one fork for each command that runs.
    # PS0 expands in the shell itself: each step keeps its result in a variable
    # and shows nothing, because the name it looks up does not exist.
    declare -gA _waft_none=()
    _waft_label='${_waft_none["=${_waft_line:=$([[ -o history ]] && HISTTIMEFORMAT= history 1)}"]-}'
    _waft_label+='${_waft_none["=${_waft_text:=${_waft_line#*[0-9][ *] }}"]-}'
    _waft_label+='${_waft_none["=${_waft_cut:=${_waft_text:0:256}}"]-}'
    _waft_label+='${_waft_cut:+;}${_waft_cut//[[:cntrl:]]/ }'
    if [ -n "${WAFT_BLOCKS-}" ]; then
      # PS0 only expands, never executes: the arithmetic inside the array
      # subscript sets the seen flag while the unset array expands to nothing.
      PS0='${_waft_noop[$((_waft_block_seen=1))]-}\e]133;C'"$_waft_label"'\e\\'"${PS0:-}"
    else
      PS0='\e]133;C'"$_waft_label"'\e\\'"${PS0:-}"
    fi
  fi

  _waft_precmd
fi
:
