@echo off
chcp 65001 >NUL
cd /d "%~dp0"
echo ============================================
echo   AXON: upload the newest version to GitHub
echo ============================================
echo.
git status --short
echo.
git add -A
git commit -m "AXON: Frosted Glass + Pop Art by default, tap ripple animation" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -m "Claude-Session: https://claude.ai/code/session_01UxytD7Efk8ZFvJJFWMaA5U"
git push origin main
if errorlevel 1 (
  echo.
  echo PUSH FAILED. Copy the text above and send it to Claude.
) else (
  echo.
  echo DONE. GitHub is now building the site (3-5 minutes).
  echo The Actions page will open: wait for the green check mark.
  start "" https://github.com/Sazexs888/axon-nmt/actions
)
echo.
pause
