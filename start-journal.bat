@echo off
setlocal

set "ROOT_DIR=%~dp0"

echo Starting Forex Journal Backend (PORT 5000)...
start "Forex Journal Backend (Port 5000)" /D "%ROOT_DIR%backend" cmd /k "set PORT=5000&& node src/server.js"

echo Starting Forex Journal Frontend (PORT 5173)...
start "Forex Journal Frontend (Port 5173)" /D "%ROOT_DIR%frontend" cmd /k "set PORT=5173&& node node_modules\vite\bin\vite.js --host localhost --port 5173"

echo Waiting for http://localhost:5173 to be ready...
powershell -NoProfile -Command "$deadline = (Get-Date).AddSeconds(20); while ((Get-Date) -lt $deadline) { try { $c = New-Object System.Net.Sockets.TcpClient('127.0.0.1', 5173); $c.Close(); exit 0 } catch { Start-Sleep -Milliseconds 300 } }; exit 1" >nul 2>&1

echo Opening http://localhost:5173 in your default browser...
start "" "http://localhost:5173"

endlocal
