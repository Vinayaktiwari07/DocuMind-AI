@echo off
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0" || exit /b 1
title DocuMind AI - keep this window open
set "PYTHONUTF8=1"
set "DOCUMIND_DATA=%CD%\data"
if exist ".venv\Scripts\python.exe" goto run
for %%V in (3.12 3.13 3.11 3.14) do (
 py -%%V -c "import sys" >nul 2>&1
 if not errorlevel 1 (
  py -%%V -m venv .venv
  if errorlevel 1 goto failure
  goto run
 )
)
if exist "%LocalAppData%\Programs\Python\Python312\python.exe" (
 "%LocalAppData%\Programs\Python\Python312\python.exe" -m venv .venv
 if errorlevel 1 goto failure
 goto run
)
python -c "import sys; assert (3,11) <= sys.version_info[:2] <= (3,14)" >nul 2>&1
if not errorlevel 1 (
 python -m venv .venv
 if errorlevel 1 goto failure
 goto run
)
where winget >nul 2>&1
if errorlevel 1 goto needpython
choice /m "Python is required. Install Python 3.12 using Windows Package Manager"
if errorlevel 2 goto needpython
winget install --exact --id Python.Python.3.12 --source winget
if errorlevel 1 goto needpython
if not exist "%LocalAppData%\Programs\Python\Python312\python.exe" (
 echo Restart the terminal and run Start.cmd again.
 pause
 exit /b 0
)
"%LocalAppData%\Programs\Python\Python312\python.exe" -m venv .venv
if errorlevel 1 goto failure
:run
".venv\Scripts\python.exe" -c "import fastapi,uvicorn,pydantic; from app.main import app" >nul 2>&1
if not errorlevel 1 goto serve
echo Downloading Python packages for the first run. Internet is needed once.
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -r requirements.txt
if errorlevel 1 goto failure
:serve
".venv\Scripts\python.exe" launch.py
if errorlevel 1 goto failure
exit /b 0
:needpython
echo Install 64-bit Python 3.12 from python.org with the Python Launcher, then run Start.cmd.
pause
exit /b 1
:failure
echo Could not start DocuMind. Read the error above and see README.md.
pause
exit /b 1
