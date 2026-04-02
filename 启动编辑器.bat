@echo off
setlocal
set "PORT=8765"
powershell -NoProfile -WindowStyle Hidden -Command "Start-Process python -ArgumentList '-m http.server %PORT%' -WorkingDirectory '%~dp0' -WindowStyle Hidden"
powershell -NoProfile -Command "Start-Sleep -Seconds 1"
start "" "http://127.0.0.1:%PORT%/index.html"
endlocal
