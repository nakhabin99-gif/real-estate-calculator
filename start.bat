@echo off
chcp 65001 >nul
title Пульс проекта
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto nonode
node scripts\start.mjs %*
if errorlevel 1 goto failed
exit /b 0

:nonode
echo Не найден Node.js.
echo Установите LTS-версию с https://nodejs.org/ и запустите start.bat ещё раз.
if not defined NO_BROWSER start "" https://nodejs.org/
pause
exit /b 1

:failed
echo.
echo Запуск не удался. Сделайте снимок этого окна и отправьте его разработчику.
pause
exit /b 1
