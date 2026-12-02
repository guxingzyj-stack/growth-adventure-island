@echo off
rem ---------------------------------------------------------------
rem  Start the local service for the primary-school question bank.
rem  This file is intentionally ASCII-only so that cmd.exe can parse it
rem  under any console code page (936 / 65001 / ...).
rem  All Chinese guidance is printed by tools/serve.mjs, because Node.js
rem  converts UTF-8 output to the console code page automatically.
rem ---------------------------------------------------------------
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 goto nonode

node tools\serve.mjs
if errorlevel 1 goto failed
goto end

:nonode
echo.
echo   [x] Node.js not found.
echo.
echo   Please install Node.js first: https://nodejs.org/
echo   then double-click this file again.
echo.
pause
goto end

:failed
echo.
echo   [x] The local server could not start.
echo.
echo   If the port is already in use, try another one:
echo       node tools\serve.mjs --port 8788
echo.
pause

:end
endlocal
