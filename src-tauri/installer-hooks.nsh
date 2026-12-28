; Run by the uninstaller before it deletes anything (docs/SPEC.md, 4.3). Horizon takes its Claude Code hooks out of the
; user's projects, so they don't point at an app that's gone. An update keeps them.
!macro NSIS_HOOK_PREUNINSTALL
  ${If} $UpdateMode <> 1
    ExecWait '"$INSTDIR\${MAINBINARYNAME}.exe" uninstall'
    ClearErrors
  ${EndIf}
!macroend
