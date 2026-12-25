; "Open in Waft" shell verbs for folders, folder backgrounds, and drives.
; HKCU matches installer currentUser scope. %V = clicked path.
; NoWorkingDirectory keeps Explorer from overriding %V (System32 on Drive).

; A console can outlive the program for a moment and Windows does not replace a
; file in use, but it does rename it.
!macro NSIS_HOOK_PREINSTALL
  Delete "$INSTDIR\OpenConsole.old.exe"
  Rename "$INSTDIR\OpenConsole.exe" "$INSTDIR\OpenConsole.old.exe"
  Delete "$INSTDIR\conpty.old.dll"
  Rename "$INSTDIR\conpty.dll" "$INSTDIR\conpty.old.dll"
  ClearErrors
!macroend

!macro NSIS_HOOK_POSTINSTALL
  Delete "$INSTDIR\OpenConsole.old.exe"
  Delete "$INSTDIR\conpty.old.dll"
  WriteRegStr HKCU "Software\Classes\Directory\shell\OpenInWaft" "" "Open in Waft"
  WriteRegStr HKCU "Software\Classes\Directory\shell\OpenInWaft" "Icon" '"$INSTDIR\waft.exe",0'
  WriteRegStr HKCU "Software\Classes\Directory\shell\OpenInWaft" "NoWorkingDirectory" ""
  WriteRegStr HKCU "Software\Classes\Directory\shell\OpenInWaft\command" "" '"$INSTDIR\waft.exe" "%V"'

  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\OpenInWaft" "" "Open in Waft"
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\OpenInWaft" "Icon" '"$INSTDIR\waft.exe",0'
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\OpenInWaft" "NoWorkingDirectory" ""
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\OpenInWaft\command" "" '"$INSTDIR\waft.exe" "%V"'

  WriteRegStr HKCU "Software\Classes\Drive\shell\OpenInWaft" "" "Open in Waft"
  WriteRegStr HKCU "Software\Classes\Drive\shell\OpenInWaft" "Icon" '"$INSTDIR\waft.exe",0'
  WriteRegStr HKCU "Software\Classes\Drive\shell\OpenInWaft" "NoWorkingDirectory" ""
  WriteRegStr HKCU "Software\Classes\Drive\shell\OpenInWaft\command" "" '"$INSTDIR\waft.exe" "%V"'
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegKey HKCU "Software\Classes\Directory\shell\OpenInWaft"
  DeleteRegKey HKCU "Software\Classes\Directory\Background\shell\OpenInWaft"
  DeleteRegKey HKCU "Software\Classes\Drive\shell\OpenInWaft"
  ${If} ${FileExists} "$INSTDIR\OpenConsole.exe"
    Sleep 2000
    Delete "$INSTDIR\OpenConsole.exe"
  ${EndIf}
  Delete "$INSTDIR\OpenConsole.old.exe"
  Delete "$INSTDIR\conpty.old.dll"
  RMDir "$INSTDIR"
!macroend
