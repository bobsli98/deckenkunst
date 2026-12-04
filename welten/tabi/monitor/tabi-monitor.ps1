# Tabi system monitor for Windows.
# Serves CPU/GPU load, temperatures and memory as JSON on http://localhost:47811/ so that the
# Tabi page can show them in its corner. Reads only; changes nothing on the system.
# Start with "Monitor starten.bat" (or: powershell -ExecutionPolicy Bypass -File tabi-monitor.ps1).
# Stop with Ctrl+C or by closing the window.

$ErrorActionPreference = 'SilentlyContinue'
$port = 47811
$inv = [System.Globalization.CultureInfo]::InvariantCulture

# ---- nvidia-smi (comes with the NVIDIA driver) ----
$smi = (Get-Command nvidia-smi -ErrorAction SilentlyContinue).Source
if (-not $smi) {
  foreach ($p in @("$env:SystemRoot\System32\nvidia-smi.exe", "$env:ProgramFiles\NVIDIA Corporation\NVSMI\nvidia-smi.exe")) { if (Test-Path $p) { $smi = $p; break } }
}

function Num($s) {
  $v = 0.0
  if ([double]::TryParse(("$s").Trim(), [System.Globalization.NumberStyles]::Float, $inv, [ref]$v)) { return $v }
  return $null
}

function Get-Gpu {
  if (-not $smi) { return $null }
  $line = & $smi --query-gpu=name,utilization.gpu,temperature.gpu,memory.used,memory.total,power.draw,fan.speed --format=csv,noheader,nounits 2>$null | Select-Object -First 1
  if (-not $line) { return $null }
  $f = $line.Split(',')
  return [ordered]@{
    name = $f[0].Trim(); load = Num $f[1]; temp = Num $f[2]; memUsed = Num $f[3]; memTotal = Num $f[4]; power = Num $f[5]; fan = Num $f[6]
  }
}

# ---- CPU temperature: LibreHardwareMonitor / OpenHardwareMonitor if running, else ACPI thermal zone ----
function Get-CpuTemp {
  foreach ($ns in @('root/LibreHardwareMonitor', 'root/OpenHardwareMonitor')) {
    $s = Get-CimInstance -Namespace $ns -ClassName Sensor -ErrorAction SilentlyContinue | Where-Object { $_.SensorType -eq 'Temperature' -and $_.Identifier -match 'cpu' }
    if ($s) {
      $pick = $s | Where-Object { $_.Name -match 'Package|Tctl|Tdie|Core Average' } | Select-Object -First 1
      if (-not $pick) { $pick = $s | Sort-Object Value -Descending | Select-Object -First 1 }
      return [double]$pick.Value
    }
  }
  # needs admin rights and many boards report a fixed value; better than nothing
  $z = Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($z -and $z.CurrentTemperature -gt 2732) { return [math]::Round($z.CurrentTemperature / 10.0 - 273.15, 1) }
  return $null
}

function Get-Stats {
  $cpu = Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor -Filter "Name='_Total'" -ErrorAction SilentlyContinue
  $load = if ($cpu) { [double]$cpu.PercentProcessorTime } else { (Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average }
  $os = Get-CimInstance Win32_OperatingSystem
  $ram = $null
  if ($os) { $ram = [ordered]@{ used = [math]::Round(($os.TotalVisibleMemorySize - $os.FreePhysicalMemory) / 1024); total = [math]::Round($os.TotalVisibleMemorySize / 1024) } }
  return [ordered]@{ cpu = [ordered]@{ load = $load; temp = (Get-CpuTemp) }; ram = $ram; gpu = (Get-Gpu); t = [DateTimeOffset]::Now.ToUnixTimeMilliseconds() }
}

$l = New-Object System.Net.HttpListener
$l.Prefixes.Add("http://localhost:$port/")
try { $l.Start() } catch {
  Write-Host "Port $port ist belegt - laeuft der Monitor schon in einem anderen Fenster?" -ForegroundColor Yellow
  Read-Host "Enter zum Schliessen"; exit 1
}

Write-Host ""
Write-Host "  Tabi-Monitor laeuft  (http://localhost:$port/)" -ForegroundColor Green
if ($smi) { Write-Host "  NVIDIA: $((Get-Gpu).name)" } else { Write-Host "  nvidia-smi nicht gefunden - GPU-Werte fehlen (NVIDIA-Treiber installiert?)" -ForegroundColor Yellow }
if ($null -eq (Get-CpuTemp)) { Write-Host "  CPU-Temperatur: nicht verfuegbar. Tipp: LibreHardwareMonitor starten, dann erscheint sie." }
Write-Host "  Fenster offen lassen (minimieren ist ok). Beenden: Strg+C oder Fenster schliessen."
Write-Host ""

$json = '{}'; $next = [DateTime]::MinValue
$task = $l.GetContextAsync()
try {
  while ($l.IsListening) {
    if ([DateTime]::Now -ge $next) { $json = (Get-Stats | ConvertTo-Json -Compress -Depth 4); $next = [DateTime]::Now.AddSeconds(2) }
    if ($task.Wait(250)) {
      $ctx = $task.Result; $task = $l.GetContextAsync()
      $r = $ctx.Response
      $r.Headers.Add('Access-Control-Allow-Origin', '*')
      $r.Headers.Add('Access-Control-Allow-Private-Network', 'true')
      $r.Headers.Add('Cache-Control', 'no-store')
      if ($ctx.Request.HttpMethod -eq 'OPTIONS') { $r.Headers.Add('Access-Control-Allow-Methods', 'GET'); $r.StatusCode = 204; $r.Close(); continue }
      $b = [System.Text.Encoding]::UTF8.GetBytes($json)
      $r.ContentType = 'application/json'; $r.ContentLength64 = $b.Length
      $r.OutputStream.Write($b, 0, $b.Length); $r.Close()
    }
  }
} finally { $l.Stop() }
