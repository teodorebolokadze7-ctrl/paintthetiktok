@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto nonode
if exist node_modules goto havemods
echo First run: installing, this takes a minute...
call npm install --omit=dev
if errorlevel 1 goto npmfail
:havemods
if exist username.txt goto havename
:askname
set "U="
set /p U=Your TikTok username, then press Enter: 
if not defined U goto askname
>username.txt echo %U%
:havename
if exist apikey.txt goto havekey
set "K="
echo.
echo TikTok needs a free key to connect. Get one at eulerstream.com (sign up, create an API key).
set /p K=Paste your key here and press Enter (or just press Enter to skip): 
if not defined K goto havekey
>apikey.txt echo %K%
:havekey
set /p NAME=<username.txt
set NAME=%NAME:@=%
set NAME=%NAME: =%
echo.
echo Starting for @%NAME% ... keep this window open while you are LIVE.
echo Your overlay link: http://127.0.0.1:3000/overlay/?u=%NAME%
echo.
node bridge.js %NAME% --open --window
echo.
echo The painter stopped. Read the message above.
pause
exit /b
:nonode
echo Node.js is not installed. One-time install: download the LTS version, click Next until done, then double-click start again.
start "" https://nodejs.org
pause
exit /b
:npmfail
echo Install failed. Check your internet connection and double-click start again.
pause
exit /b
