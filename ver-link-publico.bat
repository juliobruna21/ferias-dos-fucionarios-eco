@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "if (Test-Path link-publico-atual.txt) { Get-Content link-publico-atual.txt } else { Select-String -Path cloudflared-auto.err -Pattern 'https://.*trycloudflare.com' -AllMatches -ErrorAction SilentlyContinue | ForEach-Object { $_.Matches.Value } | Select-Object -Last 1 }"
pause
