@echo off
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0" || exit /b 1
chcp 65001 >nul
where.exe node.exe >nul 2>&1
if errorlevel 1 goto missing
node.exe -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>24 || (a===24 && b>=2) ? 0 : 1)"
if errorlevel 1 goto missing
if not exist "original\app\studio.html" goto extract
if not exist "self-host\server.mjs" goto extract
node.exe self-host\verify.mjs
if errorlevel 1 goto failed
node.exe --test "self-host/*.test.mjs"
if errorlevel 1 goto failed
echo Tayyor.
pause
exit /b 0
:missing
echo Node.js 24.24.0 ni o'rnating va oynani qayta oching.
echo https://nodejs.org/dist/latest-v24.x/
goto failed
:extract
echo ZIP faylni avval Extract All orqali to'liq oching.
:failed
pause
exit /b 1
