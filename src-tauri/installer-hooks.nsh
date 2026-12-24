; "Open in Warp_Alt" shell verbs for folders, folder backgrounds, and drives.
; HKCU matches installer currentUser scope. %V = clicked path.
; NoWorkingDirectory keeps Explorer from overriding %V (System32 on Drive).

!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr HKCU "Software\Classes\Directory\shell\OpenInWarpAlt" "" "Open in Warp_Alt"
  WriteRegStr HKCU "Software\Classes\Directory\shell\OpenInWarpAlt" "Icon" '"$INSTDIR\warp_alt.exe",0'
  WriteRegStr HKCU "Software\Classes\Directory\shell\OpenInWarpAlt" "NoWorkingDirectory" ""
  WriteRegStr HKCU "Software\Classes\Directory\shell\OpenInWarpAlt\command" "" '"$INSTDIR\warp_alt.exe" "%V"'

  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\OpenInWarpAlt" "" "Open in Warp_Alt"
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\OpenInWarpAlt" "Icon" '"$INSTDIR\warp_alt.exe",0'
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\OpenInWarpAlt" "NoWorkingDirectory" ""
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\OpenInWarpAlt\command" "" '"$INSTDIR\warp_alt.exe" "%V"'

  WriteRegStr HKCU "Software\Classes\Drive\shell\OpenInWarpAlt" "" "Open in Warp_Alt"
  WriteRegStr HKCU "Software\Classes\Drive\shell\OpenInWarpAlt" "Icon" '"$INSTDIR\warp_alt.exe",0'
  WriteRegStr HKCU "Software\Classes\Drive\shell\OpenInWarpAlt" "NoWorkingDirectory" ""
  WriteRegStr HKCU "Software\Classes\Drive\shell\OpenInWarpAlt\command" "" '"$INSTDIR\warp_alt.exe" "%V"'
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegKey HKCU "Software\Classes\Directory\shell\OpenInWarpAlt"
  DeleteRegKey HKCU "Software\Classes\Directory\Background\shell\OpenInWarpAlt"
  DeleteRegKey HKCU "Software\Classes\Drive\shell\OpenInWarpAlt"
!macroend
