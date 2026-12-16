@echo off
setlocal enabledelayedexpansion
chcp 65001 >nul
cd /d "%~dp0"
title Base Logiciels

echo ============================================
echo   Base Logiciels
echo ============================================
echo.

echo [1/4] Verification de Docker...
docker info >nul 2>&1
if not errorlevel 1 goto docker_ok
echo     Docker Desktop ne tourne pas, demarrage (peut prendre 1-2 min)...
if exist "%LOCALAPPDATA%\Programs\DockerDesktop\Docker Desktop.exe" (
    start "" "%LOCALAPPDATA%\Programs\DockerDesktop\Docker Desktop.exe"
) else (
    echo     ERREUR: Docker Desktop introuvable. Installez-le puis relancez.
    pause
    exit /b 1
)
:wait_docker
ping -n 6 127.0.0.1 >nul
docker info >nul 2>&1
if errorlevel 1 goto wait_docker
echo     Docker OK.
:docker_ok

echo.
echo [2/4] Verification du conteneur PostgreSQL...
docker ps --filter "name=gestion-logiciels-db" --format "{{.Names}}" | findstr /c:"gestion-logiciels-db" >nul 2>&1
if not errorlevel 1 goto db_running
docker ps -a --filter "name=gestion-logiciels-db" --format "{{.Names}}" | findstr /c:"gestion-logiciels-db" >nul 2>&1
if errorlevel 1 goto db_create
echo     Redemarrage du conteneur existant...
docker start gestion-logiciels-db >nul
goto db_ready
:db_create
echo     Creation du conteneur (premiere fois, telechargement image)...
docker run -d --name gestion-logiciels-db -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=gestion_logiciels -p 5432:5432 postgres:16-alpine >nul
:db_ready
:db_running
echo     Conteneur PostgreSQL actif.

echo.
echo [3/4] Attente que PostgreSQL accepte les connexions...
set /a ESSAIS=0
:wait_pg
ping -n 3 127.0.0.1 >nul
docker exec gestion-logiciels-db pg_isready -U postgres -d gestion_logiciels >nul 2>&1
if not errorlevel 1 goto pg_ok
set /a ESSAIS+=1
if !ESSAIS! lss 30 goto wait_pg
echo     ERREUR: PostgreSQL ne repond pas apres 60 secondes.
pause
exit /b 1
:pg_ok
echo     PostgreSQL OK.

echo.
echo [4/4] Demarrage du serveur sur le port 4789...
echo.
echo     Application : http://localhost:4789
echo     Cette fenetre doit rester ouverte.
echo     Fermer la fenetre (ou Ctrl+C) arrete le serveur.
echo.
start "" cmd /c "ping -n 6 127.0.0.1 >nul & start http://localhost:4789"
cd backend
if not exist node_modules (
    echo     Installation des dependances - premiere fois...
    call npm install
)
call npm run dev

endlocal