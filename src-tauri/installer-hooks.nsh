; "Open in Waft" shell verbs for folders, folder backgrounds, and drives.
; HKCU matches installer currentUser scope. %V = clicked path.
; NoWorkingDirectory keeps Explorer from overriding %V (System32 on Drive).

; Waft was called Warp_Alt before, and Windows takes the new name for another
; program. This takes Warp_Alt away first, so nobody ends up with both. Its data
; stays: Waft copies it when it starts. The uninstaller would close an open
; Warp_Alt without a word, so the person is asked before, as for an update.
Var WarpAltDir
Var WarpAltAutostart
Var WarpAltDesktop
!define WARP_ALT_UNINSTALL "Software\Microsoft\Windows\CurrentVersion\Uninstall\Warp_Alt"
!define AUTOSTART "Software\Microsoft\Windows\CurrentVersion\Run"
!macro ReplaceWarpAlt
  StrCpy $WarpAltAutostart ""
  StrCpy $WarpAltDesktop ""
  ReadRegStr $WarpAltDir HKCU "Software\Sgarrido33\Warp_Alt" ""
  ${If} $WarpAltDir == ""
    StrCpy $WarpAltDir "$LOCALAPPDATA\Warp_Alt"
  ${EndIf}
  ${If} ${FileExists} "$WarpAltDir\warp_alt.exe"
  ${AndIf} ${FileExists} "$WarpAltDir\uninstall.exe"
    !insertmacro CheckIfAppIsRunning "$WarpAltDir\warp_alt.exe" "Warp_Alt"
    ReadRegStr $WarpAltAutostart HKCU "${AUTOSTART}" "Warp_Alt"
    ${If} ${FileExists} "$DESKTOP\Warp_Alt.lnk"
      StrCpy $WarpAltDesktop "1"
    ${EndIf}
    ; With _? it runs in place, so ExecWait waits for its end. It cannot delete
    ; itself then. Silent, it never deletes the data.
    ExecWait '"$WarpAltDir\uninstall.exe" /S _?=$WarpAltDir'
    ${IfNot} ${FileExists} "$WarpAltDir\warp_alt.exe"
      Delete "$WarpAltDir\uninstall.exe"
      RMDir "$WarpAltDir"
      DeleteRegKey HKCU "${WARP_ALT_UNINSTALL}"
      DeleteRegKey HKCU "Software\Sgarrido33\Warp_Alt"
    ${EndIf}
    ClearErrors
  ${EndIf}
!macroend

; A console can outlive the program for a moment and Windows does not replace a
; file in use, but it does rename it.
!macro NSIS_HOOK_PREINSTALL
  !insertmacro ReplaceWarpAlt
  Delete "$INSTDIR\OpenConsole.old.exe"
  Rename "$INSTDIR\OpenConsole.exe" "$INSTDIR\OpenConsole.old.exe"
  Delete "$INSTDIR\conpty.old.dll"
  Rename "$INSTDIR\conpty.dll" "$INSTDIR\conpty.old.dll"
  ClearErrors
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ${If} $WarpAltAutostart != ""
    WriteRegStr HKCU "${AUTOSTART}" "${PRODUCTNAME}" "$INSTDIR\${MAINBINARYNAME}.exe "
  ${EndIf}
  ${If} $WarpAltDesktop == "1"
    Call CreateOrUpdateDesktopShortcut
  ${EndIf}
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
  ; Waft keeps the setup of the agents beside the program. The lock is only a
  ; leftover, but the receipts and backups of a connected agent have to stay, so
  ; these folders only go when they are empty.
  Delete "$LOCALAPPDATA\Waft\bridges\${BUNDLEID}\setup.lock"
  RMDir "$LOCALAPPDATA\Waft\bridges\${BUNDLEID}"
  RMDir "$LOCALAPPDATA\Waft\bridges"
  RMDir "$INSTDIR"
!macroend
