# Run from PowerShell; forward all options to the offline utility.
$ErrorActionPreference = 'Stop'
$runtimeRoot = Join-Path $env:USERPROFILE '.cache/codex-runtimes/codex-primary-runtime/dependencies'
if ($env:SCHOLARSHIP_RUNTIME) { $runtimeRoot = $env:SCHOLARSHIP_RUNTIME }
$pythonExe = Join-Path $runtimeRoot 'python/python.exe'
if (-not (Test-Path -LiteralPath $pythonExe)) {
    throw 'Codex Python runtime not found. Set SCHOLARSHIP_RUNTIME to its dependencies directory.'
}
& $pythonExe (Join-Path $PSScriptRoot 'generate.py') @args
exit $LASTEXITCODE
