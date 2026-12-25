# waft-shell-integration (zprofile)
#
# See zshenv.zsh for how ZDOTDIR is handled and the rationale on the trailing `:`.
{
  _waft_zdotdir="$ZDOTDIR"
  _waft_user_zdotdir="${WAFT_USER_ZDOTDIR:-$HOME}"
  ZDOTDIR="$_waft_user_zdotdir"
  [ -f "$_waft_user_zdotdir/.zprofile" ] && source "$_waft_user_zdotdir/.zprofile"
  if [[ "${ZDOTDIR-}" != "$_waft_user_zdotdir" || -n "${WAFT_USER_ZDOTDIR-}" ]]; then
    export WAFT_USER_ZDOTDIR="${ZDOTDIR:-$HOME}"
  fi
  ZDOTDIR="$_waft_zdotdir"
  unset _waft_zdotdir _waft_user_zdotdir
}
:
