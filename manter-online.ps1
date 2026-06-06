$ErrorActionPreference = "SilentlyContinue"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Node = "C:\Users\julio\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
$Cloudflared = Join-Path $Root "tools\cloudflared.exe"
$ServerLog = Join-Path $Root "server-auto.log"
$TunnelOut = Join-Path $Root "cloudflared-auto.log"
$TunnelErr = Join-Path $Root "cloudflared-auto.err"
$ServerErr = Join-Path $Root "server-auto.err"
$PublicLink = Join-Path $Root "link-publico-atual.txt"

function Start-EcoServer {
  $connection = Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue
  if (-not $connection) {
    Start-Process -FilePath $Node -ArgumentList "server.js" -WorkingDirectory $Root -RedirectStandardOutput $ServerLog -RedirectStandardError $ServerErr -WindowStyle Hidden
    Start-Sleep -Seconds 4
  }
}

function Start-EcoTunnel {
  $tunnel = Get-CimInstance Win32_Process | Where-Object {
    $_.CommandLine -like "*cloudflared*" -and $_.CommandLine -like "*http://127.0.0.1:8080*"
  }

  if (-not $tunnel) {
    if (Test-Path $TunnelOut) { Remove-Item $TunnelOut -Force }
    if (Test-Path $TunnelErr) { Remove-Item $TunnelErr -Force }
    Start-Process -FilePath $Cloudflared -ArgumentList "tunnel","--url","http://127.0.0.1:8080","--no-autoupdate" -WorkingDirectory $Root -RedirectStandardOutput $TunnelOut -RedirectStandardError $TunnelErr -WindowStyle Hidden
    Start-Sleep -Seconds 8
  }

  $link = Select-String -Path $TunnelErr -Pattern "https://.*trycloudflare.com" -AllMatches -ErrorAction SilentlyContinue |
    ForEach-Object { $_.Matches.Value } |
    Select-Object -Last 1

  if ($link) {
    Set-Content -LiteralPath $PublicLink -Value $link -Encoding UTF8
  }
}

while ($true) {
  Start-EcoServer
  Start-EcoTunnel
  Start-Sleep -Seconds 60
}
