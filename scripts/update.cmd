@echo off
rem Gets the newest Electron (with Chromium's security fixes), tests it, rebuilds and reopens Browser553.
cd /d "%~dp0.."
set "PATH=%ProgramFiles%\nodejs;%PATH%"
echo Waiting for Browser553 to close...
:wait
tasklist /fi "imagename eq Browser553.exe" | find /i "Browser553.exe" >nul && (timeout /t 1 >nul & goto wait)
copy /y package.json package.json.old >nul & copy /y package-lock.json package-lock.json.old >nul
echo Getting the newest version...
call npm install --no-audit --no-fund --save-dev electron@latest || goto fail
node node_modules\electron\install.js || goto fail
echo Checking that it works. This takes about a minute...
node test\all.js browse || goto fail
node scripts\build.js || goto fail
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install.ps1 -From "%CD%\dist\Browser553-win32-x64" -Project "%CD%" || goto fail
del package.json.old package-lock.json.old
echo Done.
start "" "%LOCALAPPDATA%\Programs\Browser553\Browser553.exe"
exit /b 0
:fail
echo.
echo The update did not work, so your old version was kept.
move /y package.json.old package.json >nul & move /y package-lock.json.old package-lock.json >nul
call npm install --no-audit --no-fund
node node_modules\electron\install.js
start "" "%LOCALAPPDATA%\Programs\Browser553\Browser553.exe"
pause
