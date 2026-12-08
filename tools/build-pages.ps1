# Génère le site statique (dossier docs/) à partir des matchs exportés (.json).
# Usage : powershell -File tools\build-pages.ps1 [-Source exports]
param([string]$Source = "exports")
$root = Split-Path $PSScriptRoot -Parent
$utf8 = New-Object Text.UTF8Encoding($false)
$docs = Join-Path $root "docs"
if (Test-Path $docs) { Remove-Item $docs -Recurse -Force }
New-Item -ItemType Directory -Force "$docs\assets", "$docs\data" | Out-Null
Copy-Item "$root\assets\*" "$docs\assets" -Recurse
$matches = @(); $files = [ordered]@{}
Get-ChildItem (Join-Path $root $Source) -Filter "match-*.json" | Sort-Object Name | ForEach-Object {
  $m = [IO.File]::ReadAllText($_.FullName, $utf8) | ConvertFrom-Json
  $matches += $m
  $files[$m.id] = ($_.BaseName -replace '^match-', 'match-') + ".html"
}
$json = ($matches | ConvertTo-Json -Depth 20 -Compress)
if ($matches.Count -eq 1) { $json = "[$json]" }
$data = "window.VS_STATIC = { matches: $json, files: $($files | ConvertTo-Json -Compress) };"
[IO.File]::WriteAllText("$docs\data\matches.js", $data, $utf8)
$dash = [IO.File]::ReadAllText("$root\tableau-de-bord.html", $utf8).Replace('<script src="assets/core.js">', '<script src="data/matches.js"></script>' + "`n" + '<script src="assets/core.js">')
foreach ($m in $matches) {
  $name = $files[$m.id]
  [IO.File]::WriteAllText("$docs\$name", $dash.Replace('<script src="assets/core.js">', "<script>VS_STATIC.current = '$($m.id)';</script>`n" + '<script src="assets/core.js">'), $utf8)
}
# Page des statistiques globales (tous les matchs)
$glob = [IO.File]::ReadAllText("$root\statistiques.html", $utf8).Replace('<script src="assets/core.js">', '<script src="data/matches.js"></script>' + "`n" + '<script src="assets/core.js">')
[IO.File]::WriteAllText("$docs\statistiques.html", $glob, $utf8)
Copy-Item "$PSScriptRoot\index-template.html" "$docs\index.html"
[IO.File]::WriteAllText("$docs\.nojekyll", "", $utf8)
Write-Host "$($matches.Count) match(s) -> $docs"