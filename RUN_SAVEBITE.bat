@echo off
chcp 65001 >nul
cd /d "%~dp0"
rem SaveBite: the website (FastAPI + the built React site in web\dist).
if not exist ".venv\Scripts\python.exe" (
  py -3 -m venv .venv
  if errorlevel 1 goto failed
)
".venv\Scripts\python.exe" -c "import fastapi, uvicorn" 2>nul
if errorlevel 1 (
  ".venv\Scripts\python.exe" -m pip install -r requirements.txt
  if errorlevel 1 goto failed
)
".venv\Scripts\python.exe" setup_admin.py --ensure
if errorlevel 1 goto failed
rem web\dist ships ready-built. If it is missing and Node is installed, build it.
if not exist "web\dist\index.html" (
  where npm >nul 2>nul && (pushd web & call npm install & call npm run build & popd)
)
start "" http://127.0.0.1:8000
".venv\Scripts\python.exe" -m uvicorn api:app --host 127.0.0.1 --port 8000
if errorlevel 1 goto failed
exit /b 0
:failed
echo SaveBite could not start. Check the error above.
pause
