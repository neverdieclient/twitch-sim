@echo off
chcp 65001 >nul
title Twitch Sim
cd /d "%~dp0"

where python >nul 2>nul
if errorlevel 1 (
  echo Python не найден. Установи Python 3 и запусти снова.
  pause
  exit /b 1
)

start "" http://localhost:8777/
python server.py 8777
pause
