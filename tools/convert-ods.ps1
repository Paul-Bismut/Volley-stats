# Convertit un onglet de l'ancien tableur (.ods, saison precedente) en match JSON importable.
# Les anciennes stats sont des TOTAUX par joueur : on cree autant d'actions que de totaux, sans ordre ni score.
# Usage : powershell -ExecutionPolicy Bypass -File tools\convert-ods.ps1 -Sheet "Aubenas-ESMT" -Opp "Aubenas" -Date "2025-10-12"
param(
  [string]$Source = 'C:\Users\parascan\Documents\PERSO\volley\stats (version 1).ods',
  [Parameter(Mandatory = $true)][string]$Sheet,
  [Parameter(Mandatory = $true)][string]$Opp,
  [string]$Date = '',
[string]$Season = '2025-26',
  [string]$Out = ''
)
$ErrorActionPreference = 'Stop'
if (-not $Out) { $Out = Join-Path (Split-Path (Split-Path $MyInvocation.MyCommand.Path -Parent) -Parent) 'anciens-matchs' }
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$T = 'urn:oasis:names:tc:opendocument:xmlns:table:1.0'

# --- lecture de l'onglet (copie du .ods, car il peut etre ouvert dans un tableur) ---
$tmp = Join-Path $env:TEMP ('ods_' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $tmp | Out-Null
$fs = New-Object IO.FileStream($Source, 'Open', 'Read', 'ReadWrite,Delete')
$zip = New-Object IO.Compression.ZipArchive($fs, 'Read')
$entry = $zip.GetEntry('content.xml')
$sr = New-Object IO.StreamReader($entry.Open(), [Text.Encoding]::UTF8)
[xml]$x = $sr.ReadToEnd(); $sr.Close(); $zip.Dispose(); $fs.Close()
Remove-Item -Recurse -Force $tmp
$ns = New-Object Xml.XmlNamespaceManager($x.NameTable)
$ns.AddNamespace('table', $T); $ns.AddNamespace('text', 'urn:oasis:names:tc:opendocument:xmlns:text:1.0')
$tb = $x.SelectNodes('//table:table', $ns) | Where-Object { $_.GetAttribute('name', $T) -eq $Sheet }
if (-not $tb) { throw "Onglet introuvable : $Sheet" }

$grid = @{}   # "ligne,colonne" -> texte
$r = 0
foreach ($row in $tb.SelectNodes('table:table-row', $ns)) {
  $rep = [int]($row.GetAttribute('number-rows-repeated', $T)); if (-not $rep) { $rep = 1 }
  $c = 0
  foreach ($cell in $row.SelectNodes('table:table-cell|table:covered-table-cell', $ns)) {
    $cr = [int]($cell.GetAttribute('number-columns-repeated', $T)); if (-not $cr) { $cr = 1 }
    $txt = (($cell.SelectNodes('text:p', $ns) | ForEach-Object { $_.InnerText }) -join ' ').Trim()
    if ($txt -ne '' -and $cr -lt 50 -and $rep -lt 50) { for ($k = 0; $k -lt $cr; $k++) { $grid["$r,$($c + $k)"] = $txt } }
    $c += $cr
  }
  $r += $rep
}
$maxR = ($grid.Keys | ForEach-Object { [int]($_ -split ',')[0] } | Measure-Object -Maximum).Maximum
function Cell($rr, $cc) { $k = "$rr,$cc"; if ($grid.ContainsKey($k)) { $grid[$k] } else { '' } }
function Norm($s) {
  $d = $s.Normalize([Text.NormalizationForm]::FormD)
  $sb = New-Object Text.StringBuilder
  foreach ($ch in $d.ToCharArray()) { if ([Globalization.CharUnicodeInfo]::GetUnicodeCategory($ch) -ne 'NonSpacingMark') { [void]$sb.Append($ch) } }
  ($sb.ToString().ToLower() -replace '[^a-z0-9 ]', ' ' -replace '\s+', ' ').Trim()
}
function Num($s) { $v = 0; if ([int]::TryParse(($s -replace '\s', ''), [ref]$v)) { $v } else { $null } }

# --- effectif de la saison precedente (numeros stables d'un match a l'autre) ---
$alias = @{ 'niel' = 'Neil'; 'neil' = 'Neil'; 'ehpadric' = 'Ephadric'; 'epahdric' = 'Ephadric'; 'ephadric' = 'Ephadric'; 'batiste' = 'Baptiste'; 'baptiste' = 'Baptiste'; 'benoit' = 'Benoit'; 'airbusric' = 'Airbusric'; 'petit n' = 'Nathan' }
$master = @(
  @{ n = 'Benoit'; num = 1; pos = 'R4' }, @{ n = 'Neil'; num = 2; pos = 'R4' }, @{ n = 'Kilian'; num = 3; pos = 'R4' },
  @{ n = 'Cyril'; num = 4; pos = 'R4' }, @{ n = 'Ephadric'; num = 5; pos = 'PT' }, @{ n = 'Airbusric'; num = 6; pos = 'PT' },
  @{ n = 'Tristan'; num = 7; pos = 'C' }, @{ n = 'Axel'; num = 8; pos = 'C' }, @{ n = 'Adri'; num = 9; pos = 'C' },
  @{ n = 'Baptiste'; num = 10; pos = 'P' }, @{ n = 'Quentin'; num = 11; pos = 'L' }, @{ n = 'Thomas'; num = 12; pos = 'P' },
  @{ n = 'Nathan'; num = 13; pos = 'P' }, @{ n = 'Nils'; num = 14; pos = 'C' }, @{ n = 'Grand N'; num = 15; pos = 'C' }
)
$SETTER = 20   # passeur inconnu (utilise seulement si plusieurs passeurs ont joue)
$roster = @{}  # num -> objet
function PlayerNum($raw) {
  $k = Norm $raw
  $name = if ($alias.ContainsKey($k)) { $alias[$k] } else { (Get-Culture).TextInfo.ToTitleCase($raw.ToLower()) }
  $m = $master | Where-Object { $_.n -eq $name }
  if (-not $m) { $next = 30 + @($master | Where-Object { $_.num -ge 30 }).Count; $m = @{ n = $name; num = $next; pos = 'R4' }; $script:master += , $m }
  $script:roster[[int]$m.num] = [ordered]@{ num = [int]$m.num; name = $m.n; pos = $m.pos }
  [int]$m.num
}

$events = New-Object Collections.ArrayList
function Uid { -join ((1..10) | ForEach-Object { 'abcdefghijklmnopqrstuvwxyz0123456789'[(Get-Random -Maximum 36)] }) }
function Add-Ev($team, $player, $skill, $grade, $count, $extra) {
  for ($i = 0; $i -lt $count; $i++) {
    $e = [ordered]@{ id = Uid; kind = 'action'; team = $team }
    if ($null -ne $player) { $e.player = $player }
    $e.skill = $skill; $e.grade = $grade
    if ($extra) { foreach ($k in $extra.Keys) { $e[$k] = $extra[$k] } }
    [void]$events.Add($e)
  }
}
$report = New-Object Collections.ArrayList

# --- 1. tableau principal : une ligne par joueur (points d'attaque, contres, fautes, service) ---
$hdr = $null
for ($i = 0; $i -le $maxR; $i++) { for ($j = 0; $j -le 20; $j++) { if ((Norm (Cell $i $j)) -eq 'faute service') { $hdr = $i; break } }; if ($null -ne $hdr) { break } }
if ($null -eq $hdr) { throw "Entete du tableau principal introuvable (colonne 'Faute service')." }
$cols = @{}; $grp = @{}
$cur = ''
for ($j = 1; $j -le 20; $j++) {
  $g = Norm (Cell ($hdr - 1) $j); if ($g) { $cur = $g }
  $grp[$j] = $cur
  $lab = Norm (Cell $hdr $j)
  if ($lab) { $cols[$j] = $lab }
}
$svcStart = ($cols.GetEnumerator() | Where-Object { $_.Value -eq 'bonne' } | Sort-Object Name | Select-Object -First 1).Name
for ($i = $hdr + 1; $i -le $maxR; $i++) {
  $who = Cell $i 0; if (-not $who) { break }
  $p = PlayerNum $who
  foreach ($j in $cols.Keys) {
    $n = Num (Cell $i $j); if (-not $n) { continue }
    $lab = $cols[$j]; $isSvc = ($j -ge $svcStart); $inBloc = ($grp[$j] -eq 'bloc')
    if ($isSvc) {
      # colonnes "Recep adv" : qualite de la reception ADVERSE sur notre service
      switch ($lab) {
        'bonne' { Add-Ev 'us' $p 'S' '-' $n $null }       # reception adverse parfaite
        'moyenne' { Add-Ev 'us' $p 'S' '!' $n $null }
        'mauvaise' { Add-Ev 'us' $p 'S' '+' $n $null }     # reception adverse en difficulte
        'ace' { Add-Ev 'us' $p 'S' '#' $n $null }
        'faute service' { Add-Ev 'us' $p 'S' '=' $n $null }
      }
    } elseif ($inBloc) {
      switch ($lab) {
        'bloc' { Add-Ev 'us' $p 'B' '#' $n $null }          # point de contre
        'bloc out' { Add-Ev 'us' $p 'B' '/' $n $null }      # contre-out (point pour l'attaquant)
        { $_ -like 'faute*' } { Add-Ev 'us' $p 'B' '=' $n $null }
      }
    } else {
      switch ($lab) {
        'attaque side' { Add-Ev 'us' $p 'A' '#' $n @{ weServed = $false } }
        'attaque rallye' { Add-Ev 'us' $p 'A' '#' $n $null }
        'points' { Add-Ev 'us' $p 'A' '#' $n $null }
        'attaque def' { Add-Ev 'us' $p 'A' '-' $n $null }   # attaque defendue par l'adversaire
        'bloc' { Add-Ev 'us' $p 'A' '/' $n $null }          # attaque contree
        { $_ -like 'faute*' } { Add-Ev 'us' $p 'A' '=' $n $null }
      }
    }
  }
}
# --- 2. reception (Bonne / Moyenne / Mauvaise par joueur) ---
$rh = $null
for ($i = 0; $i -le $maxR; $i++) { if ((Norm (Cell $i 0)) -eq 'recep' -and (Norm (Cell $i 1)) -eq 'bonne') { $rh = $i; break } }
if ($null -ne $rh) {
  for ($i = $rh + 1; $i -le $maxR; $i++) {
    $who = Cell $i 0; if (-not $who -or (Norm $who) -eq 'recep') { break }
    $p = PlayerNum $who
    Add-Ev 'us' $p 'R' '+' ([int](Num (Cell $i 1))) $null
    Add-Ev 'us' $p 'R' '!' ([int](Num (Cell $i 2))) $null
    Add-Ev 'us' $p 'R' '-' ([int](Num (Cell $i 3))) $null
  }
}

# --- 3. distribution (zones visees par le passeur) ---
$setters = @($roster.Values | Where-Object { $_.pos -eq 'P' })
if ($setters.Count -eq 1) { $SETTER = [int]$setters[0].num }
for ($i = 0; $i -le $maxR; $i++) {
  for ($j = 0; $j -le 20; $j++) {
    if ((Norm (Cell $i $j)) -eq 'distrib side') {
      $row = $i + 1
      for ($k = 1; $k -le 5; $k++) {
        $z = Num (Cell $i ($j + $k)); $n = Num (Cell $row ($j + $k))
        if ($z -and $n) { Add-Ev 'us' $SETTER 'E' $null $n @{ target = $z } }
      }
    }
  }
}
if (($events | Where-Object { $_.skill -eq 'E' }) -and -not $roster.ContainsKey($SETTER)) { $roster[$SETTER] = [ordered]@{ num = $SETTER; name = 'Passeur (inconnu)'; pos = 'P' } }

# --- 4. fautes adverses (total des sets) ---
$advFaults = 0; $setCount = 0
for ($i = 1; $i -le $maxR; $i++) {
  for ($j = 0; $j -le 8; $j++) {
    if ((Norm (Cell $i $j)) -eq 'fautes adv') {
      $sum = 0; $tot = $null; $cnt = 0
      for ($k = $j + 1; $k -le $j + 8; $k++) {
        $h = Norm (Cell ($i - 1) $k); $v = Num (Cell $i $k)
        if ($h -like 'set*' -and (Cell $i $k) -ne '') { $cnt++ }
        if ($h -like 'set*' -and $v) { $sum += $v } elseif ($h -eq 'total' -and $v) { $tot = $v }
      }
      if ($null -eq $tot -and (Num (Cell $i ($j + 6)))) { }
      $advFaults = if ($tot) { $tot } else { $sum }
      if ($cnt -gt $setCount) { $setCount = $cnt }
    }
  }
}
if ($advFaults) { Add-Ev 'them' $null 'F' '=' $advFaults $null }

# --- 5. match ---
$rosterList = @($roster.Values | Sort-Object { $_.num })
$libs = @($rosterList | Where-Object { $_.pos -eq 'L' })
$field = @($rosterList | Where-Object { $_.pos -ne 'L' })
$used = @{}; $lineup = @()
foreach ($want in @('P', 'R4', 'C', 'PT', 'R4', 'C')) { $p = $field | Where-Object { $_.pos -eq $want -and -not $used.ContainsKey($_.num) } | Select-Object -First 1; if ($p) { $used[$p.num] = 1; $lineup += [int]$p.num } }
foreach ($p in $field) { if ($lineup.Count -lt 6 -and -not $used.ContainsKey($p.num)) { $used[$p.num] = 1; $lineup += [int]$p.num } }
$note = [regex]::Unescape('Match import\u00e9 depuis l\u2019ancien tableur : totaux par joueur uniquement. Pas d\u2019ordre des actions, de score, ni de rotations. Les passes sont attribu\u00e9es au passeur du match.')
$match = [ordered]@{
  id = (Uid); opp = $Opp; date = $Date; season = $Season; comp = "Saison 25-26 (tableur : $Sheet)"; createdAt = [long]([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())
  roster = $rosterList
  sets = @([ordered]@{ lineup = $lineup; libero = $(if ($libs) { $libs[0].num } else { $null }); weServeFirst = $true })
  events = $events
  aggregate = [ordered]@{ source = "$Sheet"; note = $note; sets = $setCount; setScores = @() }
  updatedAt = [long]([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())
}
New-Item -ItemType Directory -Force $Out | Out-Null
$safe = (($Sheet) -replace '[^\w-]+', '_')
$file = Join-Path $Out ("match-$(if ($Date) { $Date } else { 'sans-date' })-$safe.json")
[IO.File]::WriteAllText($file, ($match | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding($false)))
$by = $events | Group-Object { "$($_.team) $($_.skill) $($_.grade)" } | Sort-Object Name | ForEach-Object { "$($_.Name)=$($_.Count)" }
"$($events.Count) actions -> $file"
$by -join '  '
