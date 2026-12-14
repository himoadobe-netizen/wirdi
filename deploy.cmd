@echo off
rem ============================================================================
rem  deploy.cmd  -  one command to publish the site (GitHub Pages)
rem
rem    deploy                      check, build, commit, push, wait for the deploy, verify the live site
rem    deploy "my message"         same, with your own commit message
rem    deploy --dry                check + build only (commits nothing, pushes nothing)
rem    deploy --redeploy           rebuild/redeploy the site without any new commit
rem    deploy --status             show the latest deploy result and check the live site (read-only)
rem    deploy --db                 also run "supabase db push" (apply DB migrations)  [opt-in]
rem    deploy --nowait             do not wait for GitHub Actions
rem    deploy --nopause            do not pause at the end (for scripts)
rem
rem  Live site: https://himoadobe-netizen.github.io/wirdi/
rem  Requires: git, node, python  (gh = GitHub CLI is optional: used only to wait for the deploy)
rem ============================================================================
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0" || (echo [ERROR] cannot enter the project folder & exit /b 1)
title Wirdi - deploy

set "SITE=https://himoadobe-netizen.github.io/wirdi/"
set "ACTIONS=https://github.com/himoadobe-netizen/wirdi/actions"
set "DRY=0"
set "WITHDB=0"
set "NOWAIT=0"
set "NOPAUSE=0"
set "REDEPLOY=0"
set "STATUS=0"
set "MSG="
set "PYTHONIOENCODING=utf-8"

:parse
if "%~1"=="" goto parsed
if /i "%~1"=="--dry" (set "DRY=1" & shift & goto parse)
if /i "%~1"=="--db" (set "WITHDB=1" & shift & goto parse)
if /i "%~1"=="--nowait" (set "NOWAIT=1" & shift & goto parse)
if /i "%~1"=="--nopause" (set "NOPAUSE=1" & shift & goto parse)
if /i "%~1"=="--redeploy" (set "REDEPLOY=1" & shift & goto parse)
if /i "%~1"=="--status" (set "STATUS=1" & shift & goto parse)
if /i "%~1"=="--help" goto help
if /i "%~1"=="-h" goto help
if /i "%~1"=="/?" goto help
if defined MSG (set "MSG=!MSG! %~1") else (set "MSG=%~1")
shift
goto parse

:help
echo.
echo   deploy                    check, build, commit, push, wait for the deploy, verify the live site
echo   deploy "my message"       same, with your own commit message
echo   deploy --dry              check + build only (commits nothing, pushes nothing)
echo   deploy --redeploy        rebuild the live site without any new commit
echo   deploy --status          show the latest deploy result + check the live site
echo   deploy --db              also run supabase db push (opt-in)
echo   deploy --nowait          do not wait for GitHub Actions
echo   deploy --nopause         do not pause at the end
echo.
echo   Live site: %SITE%
echo.
exit /b 0

:parsed
echo.
echo ==============================================================
echo   Wirdi deploy
echo ==============================================================

if "!STATUS!"=="1" goto statuscheck

rem ---------- 0. tools ----------
call :need git || goto fail
call :need node || goto fail
call :need python || goto fail
git rev-parse --is-inside-work-tree >nul 2>&1 || (echo [ERROR] this folder is not a git repository & goto fail)
set "BR="
for /f "delims=" %%b in ('git branch --show-current') do set "BR=%%b"
if /i not "!BR!"=="main" (echo [ERROR] you are on branch "!BR!", not "main" & goto fail)

rem ---------- 1. JavaScript syntax ----------
echo.
echo [1/6] Checking JavaScript syntax...
for %%f in (hub\js\*.js hub\sw.js public\js\*.js public\sw.js) do (
    node --check "%%f" >nul 2>&1 || (echo [ERROR] syntax error in %%f & node --check "%%f" & goto fail)
)
echo       OK

rem ---------- 2. files / JSON / lock ----------
echo.
echo [2/6] Checking files, JSON data and the PIN lock...
python -I tools\predeploy.py check || goto fail

rem ---------- 3. service-worker version ----------
echo.
echo [3/6] Service-worker cache version...
if "!DRY!"=="1" (python -I tools\predeploy.py bump --check) else (python -I tools\predeploy.py bump || goto fail)

rem ---------- 4. build ----------
echo.
echo [4/6] Building the site (dist)... this can take a minute
python -I tools\build_site.py || goto fail
for %%f in (dist\index.html dist\sw.js dist\wird\index.html dist\wird\sw.js) do (
    if not exist "%%f" (echo [ERROR] build is missing %%f & goto fail)
)
echo       OK

rem ---------- dry run stops here ----------
if "!DRY!"=="1" (
    echo.
    echo [DRY RUN] checking that pushing would work...
    git push --dry-run origin main 2>&1
    echo.
    echo [DRY RUN] done. Nothing was committed or pushed.
    goto done
)

rem ---------- 5. DB (opt-in) ----------
if "!WITHDB!"=="1" (
    echo.
    echo [DB] supabase db push ...
    where supabase >nul 2>&1 || (echo [ERROR] supabase CLI is not installed & goto fail)
    call supabase db push || (echo [ERROR] supabase db push failed & goto fail)
)

rem ---------- 5. commit ----------
echo.
echo [5/6] Saving changes (commit)...
set "TS="
for /f "usebackq delims=" %%t in (`powershell -NoProfile -Command "Get-Date -Format 'yyyy-MM-dd HH:mm'"`) do set "TS=%%t"
if not defined MSG set "MSG=deploy: !TS!"
set "PATHS="
for %%p in (hub public tools .github supabase netlify netlify.toml deploy.cmd PROJECT_MAP.md CLAUDE.md .gitignore) do (
    if exist "%%p" set "PATHS=!PATHS! %%p"
)
git add -A -- !PATHS! >nul 2>&1 || (echo [ERROR] git add failed & goto fail)
python -I tools\predeploy.py staged || (git reset -q & goto fail)
git diff --cached --quiet
if errorlevel 1 (
    git commit -q -m "!MSG!" || goto fail
    echo       committed: !MSG!
) else (
    echo       no new changes to commit
)

rem ---------- 6. sync + push ----------
echo.
echo [6/6] Pushing to GitHub...
git fetch -q origin main || (echo [ERROR] cannot reach GitHub - check your internet / login & goto fail)
set "BEHIND=0"
for /f %%c in ('git rev-list --count HEAD..origin/main') do set "BEHIND=%%c"
if not "!BEHIND!"=="0" (
    echo       GitHub has !BEHIND! newer commits - rebasing on top of them...
    git pull --rebase --autostash origin main || (echo [ERROR] rebase failed. Fix the conflicts shown above, then run: git rebase --continue ^& deploy & goto fail)
)
set "AHEAD=0"
for /f %%c in ('git rev-list --count origin/main..HEAD') do set "AHEAD=%%c"
if "!AHEAD!"=="0" if "!REDEPLOY!"=="0" (
    echo.
    echo Nothing new to deploy - GitHub already has your latest commit.
    echo Use "deploy --redeploy" to rebuild the live site anyway.
    goto done
)
if not "!AHEAD!"=="0" (
    git push origin main || (echo [ERROR] push failed & goto fail)
    echo       pushed !AHEAD! commits
)
set "SHA="
for /f %%s in ('git rev-parse HEAD') do set "SHA=%%s"

if "!REDEPLOY!"=="1" (
    where gh >nul 2>&1 || (echo [ERROR] --redeploy needs the GitHub CLI ^(gh^) & goto fail)
    gh workflow run pages.yml --ref main || (echo [ERROR] could not start the workflow & goto fail)
    echo       redeploy requested
    ping -n 6 127.0.0.1 >nul
)

rem ---------- wait for the Pages deploy ----------
if "!NOWAIT!"=="1" goto linkonly
where gh >nul 2>&1 || goto linkonly
echo.
echo Waiting for GitHub Actions to build and publish...
set "RID="
set "TRIES=0"
:findrun
if "!REDEPLOY!"=="1" (
    for /f "delims=" %%r in ('gh run list --workflow=pages.yml --limit 1 --json databaseId --jq ".[0].databaseId" 2^>nul') do set "RID=%%r"
) else (
    for /f "delims=" %%r in ('gh run list --workflow=pages.yml --commit !SHA! --limit 1 --json databaseId --jq ".[0].databaseId" 2^>nul') do set "RID=%%r"
)
if "!RID!"=="null" set "RID="
if defined RID goto havrun
set /a TRIES+=1
if !TRIES! geq 20 goto linkonly
ping -n 4 127.0.0.1 >nul
goto findrun

:havrun
echo       run #!RID!  (%ACTIONS%/runs/!RID!)
set "TRIES=0"
:poll
set "ST="
for /f "delims=" %%s in ('gh run view !RID! --json status --jq ".status" 2^>nul') do set "ST=%%s"
if /i "!ST!"=="completed" goto polled
set /a TRIES+=1
if !TRIES! geq 150 (echo [WARN] still running after ~12 minutes - stop waiting. Follow it at %ACTIONS% & goto done)
<nul set /p "=."
ping -n 6 127.0.0.1 >nul
goto poll

:polled
echo.
set "CON="
for /f "delims=" %%s in ('gh run view !RID! --json conclusion --jq ".conclusion" 2^>nul') do set "CON=%%s"
if /i not "!CON!"=="success" (
    echo [ERROR] the deploy finished with result: !CON!
    echo         details: %ACTIONS%/runs/!RID!
    goto fail
)
echo       deploy finished: success

rem ---------- verify the live site ----------
:verify
where curl >nul 2>&1 || goto done
echo.
echo Verifying the live site...
set "BAD=0"
for %%u in ("" "wird/" "sw.js" "manifest.json") do (
    set "CODE="
    for /f %%c in ('curl -s -L -o nul -w "%%{http_code}" "%SITE%%%~u?t=%RANDOM%" 2^>nul') do set "CODE=%%c"
    echo       !CODE!  %SITE%%%~u
    if not "!CODE!"=="200" set "BAD=1"
)
if "!BAD!"=="1" (echo [WARN] some files did not answer 200 yet - GitHub may still be propagating, wait a minute and refresh)
goto done

:statuscheck
where gh >nul 2>&1 || (echo [ERROR] --status needs the GitHub CLI ^(gh^) & goto fail)
set "RID="
for /f "delims=" %%r in ('gh run list --workflow=pages.yml --limit 1 --json databaseId --jq ".[0].databaseId" 2^>nul') do set "RID=%%r"
if "!RID!"=="null" set "RID="
if not defined RID (echo [ERROR] no deploy runs found & goto fail)
set "ST="
set "CON="
set "WHEN="
for /f "delims=" %%s in ('gh run view !RID! --json status --jq ".status" 2^>nul') do set "ST=%%s"
for /f "delims=" %%s in ('gh run view !RID! --json conclusion --jq ".conclusion" 2^>nul') do set "CON=%%s"
for /f "delims=" %%s in ('gh run view !RID! --json createdAt --jq ".createdAt" 2^>nul') do set "WHEN=%%s"
echo.
echo Latest deploy: run #!RID!   started !WHEN!
echo   status: !ST!    result: !CON!
echo   %ACTIONS%/runs/!RID!
goto verify

:linkonly
echo.
echo Pushed. GitHub will publish in about a minute:
echo   %SITE%
echo Progress: %ACTIONS%
goto done

:done
echo.
echo ==============================================================
echo   Done.   %SITE%
echo   (open it on your phone after a minute; the lock code is asked once per device)
echo ==============================================================
echo.
if "!NOPAUSE!"=="0" pause
endlocal & exit /b 0

:fail
echo.
echo ==============================================================
echo   STOPPED - something above failed. Nothing broken was published.
echo ==============================================================
echo.
if "!NOPAUSE!"=="0" pause
endlocal & exit /b 1

:need
where %1 >nul 2>&1 && exit /b 0
echo [ERROR] "%1" is not installed or not in PATH.
exit /b 1
