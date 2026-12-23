# Shikigami for Windows. Install a verified GitHub release without a token.
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
# Use framework APIs in both Windows PowerShell and PowerShell 7, even when
# running as a child of a shell with a different PSModulePath.
function Get-ShikiArchiveHash([string]$Path) {
  $Stream = [IO.File]::OpenRead($Path)
  $Hasher = [Security.Cryptography.SHA256]::Create()
  try { return [BitConverter]::ToString($Hasher.ComputeHash($Stream)).Replace("-", "").ToLowerInvariant() }
  finally { $Hasher.Dispose(); $Stream.Dispose() }
}
function Expand-ShikiBinary([string]$Path, [string]$Name, [string]$Destination) {
  if (-not ("System.IO.Compression.ZipFile" -as [type])) {
    [void][Reflection.Assembly]::LoadWithPartialName("System.IO.Compression.FileSystem")
  }
  $ZipFile = [IO.Compression.ZipFile]::OpenRead($Path)
  try {
    $Entry = $ZipFile.GetEntry($Name)
    if (!$Entry) { throw "Missing $Name in archive" }
    [IO.Compression.ZipFileExtensions]::ExtractToFile($Entry, $Destination, $false)
  } finally { $ZipFile.Dispose() }
}

$Repo = "leeguooooo/shikigami"
if ($env:PROCESSOR_ARCHITECTURE -notin @("AMD64", "ARM64")) { throw "64-bit Windows required" }
$Dir = if ($env:SHIKIGAMI_INSTALL_DIR) { $env:SHIKIGAMI_INSTALL_DIR } else { Join-Path $HOME ".local\bin" }
$Tag = $env:SHIKIGAMI_VERSION
if (!$Tag -or $Tag -eq "latest") {
  $Request = [Net.HttpWebRequest]::Create("https://github.com/$Repo/releases/latest")
  $Request.Method = "HEAD"
  $Request.AllowAutoRedirect = $false
  $Response = $Request.GetResponse()
  try { $Location = $Response.Headers["Location"] } finally { $Response.Close() }
  $Prefix = "https://github.com/$Repo/releases/tag/"
  if (!$Location -or !$Location.StartsWith($Prefix)) { throw "Invalid Shikigami release location" }
  $Tag = $Location.Substring($Prefix.Length)
}
if ($Tag -cnotmatch '^v[0-9]+\.[0-9]+\.[0-9]+$') { throw "Invalid stable release" }
$Url = "https://github.com/$Repo/releases/download/$Tag/shikigami-windows-x64.zip"
$Temp = Join-Path ([IO.Path]::GetTempPath()) ("shiki-" + [guid]::NewGuid())
New-Item -ItemType Directory $Temp | Out-Null
try {
  $Zip = Join-Path $Temp "shikigami.zip"
  Invoke-WebRequest $Url -UseBasicParsing -OutFile $Zip
  Invoke-WebRequest "$Url.sha256" -UseBasicParsing -OutFile "$Zip.sha256"
  $Expected = ((Get-Content "$Zip.sha256" -Raw).Trim() -split "\s+")[0]
  if ((Get-ShikiArchiveHash $Zip) -ne $Expected) { throw "Invalid Shikigami checksum" }
  $Binary = Join-Path $Temp "shikigami.exe"
  Expand-ShikiBinary $Zip "shikigami.exe" $Binary
  $Version = & $Binary --version
  if ($LASTEXITCODE -ne 0 -or $Version -ne "shikigami $($Tag.Substring(1))") { throw "Version mismatch" }
  New-Item -ItemType Directory -Path $Dir -Force | Out-Null
  $Target = Join-Path $Dir "shikigami.exe"
  $Backup = "$Target.old-$([guid]::NewGuid())"
  if (Test-Path $Target) { Move-Item -LiteralPath $Target -Destination $Backup }
  try { Move-Item -LiteralPath $Binary -Destination $Target } catch {
    if (Test-Path $Backup) { Move-Item -LiteralPath $Backup -Destination $Target }
    throw
  }
  if (Test-Path $Backup) { Remove-Item -LiteralPath $Backup -ErrorAction SilentlyContinue }
  $UserPath = [string][Environment]::GetEnvironmentVariable("Path", "User")
  if (($UserPath -split ";") -notcontains $Dir) {
    [Environment]::SetEnvironmentVariable("Path", (($UserPath.TrimEnd(";") + ";" + $Dir).TrimStart(";")), "User")
  }
  Write-Host "Installed $Version in $Dir"
  if ($env:SHIKIGAMI_INSTALL_SKILL -ne "0") {
    & $Target skill install
    if ($LASTEXITCODE -ne 0) { Write-Host "The skill was not installed. Try again: shikigami skill install" }
    $global:LASTEXITCODE = 0
  }
} finally { Remove-Item -LiteralPath $Temp -Force -Recurse -ErrorAction SilentlyContinue }
