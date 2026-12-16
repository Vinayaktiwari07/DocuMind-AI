@echo off
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0" || exit /b 1
set "TARGET=D:\DocuMindAI"
if not exist "D:\" (
 echo D: drive nahi mila. Extracted folder se Start.cmd run karein.
 pause
 exit /b 1
)
if /i "%CD%"=="%TARGET%" goto launch
if exist "%TARGET%\" (
 echo D:\DocuMindAI already exists. No existing files were changed.
 echo If this is your previous installation, open D:\DocuMindAI\Start.cmd.
 echo Otherwise move your previous folder somewhere safe and run this again.
 pause
 exit /b 1
)
if not exist "static\client.js" goto missing
if not exist "app\main.py" goto missing
if not exist "Start.cmd" goto missing
echo Installing the project in D:\DocuMindAI ...
robocopy "%CD%" "%TARGET%" /E /R:1 /W:1 /XJ /XD .git .venv __pycache__ node_modules data uploads backups /XF *.sqlite* *.db .env* /NFL /NDL /NJH
if errorlevel 8 (
 echo Copy failed. Check free space and access to D:.
 pause
 exit /b 1
)
:launch
call "%TARGET%\Start.cmd"
exit /b %errorlevel%
:missing
echo Extract the complete ZIP first. Do not open this file from inside a ZIP.
pause
exit /b 1
