param([string]$Dst, [string]$Map, [string]$Shots, [string]$T2File, [string]$SkipSubs = '', [int]$ExpectFields, [string]$TestedBy = 'Automated Execution - Claude + Playwright')
# Official validation run fill (2026-12-03): fills Table 2 values, and for every Table 3 substep that has SHOT files: IS/IS NOT-style dropdowns = entry 2 (the expected value),
# the Attachment # text = "<first shot>-<last shot>" (letter-suffixed SQL pages) or the shot name, the P/F dropdown = entry 2 (P).
# Tested By Name (T5 r2 c2) = -TestedBy (Mason decision 2026-12-03: "Automated Execution - Claude + Playwright"). NOT filled: Comment column, Deviations, Conclusion, dates, signatures, Reviewed By; substeps in -SkipSubs and substeps with no shot and no Attachment field.
# Works on a COPY ($Dst). Index based (FormFields.Item(n)) per the field map made by dump_ff.ps1.
$ErrorActionPreference = 'Stop'
$skip = @($SkipSubs.Split(',') | Where-Object { $_ })
$t2 = @(Get-Content $T2File)
$w = New-Object -ComObject Word.Application; $w.Visible = $false; $w.DisplayAlerts = 0
$count = 0; $att = @{}
try {
  $d = $w.Documents.Open($Dst, [ref]$false, [ref]$false)
  if ($d.FormFields.Count -ne $ExpectFields) { throw "expected $ExpectFields fields, found $($d.FormFields.Count)" }
  if ($d.ProtectionType -ne -1) { $d.Unprotect('') }
  foreach ($line in (Get-Content $Map | Select-Object -Skip 1)) {
    $p = $line.Split('|'); $n = [int]$p[0]; $type = [int]($p[1] -replace 't=', ''); $loc = $p[2]; $sub = ($p[3] -replace 'sub=', '')
    $ff = $d.FormFields.Item($n)
    if ($ff.Type -ne $type) { throw "field $n type mismatch" }
    if ($loc -eq 'T5 r2 c2' -and $type -eq 70) { $ff.Result = $TestedBy; $count++; continue }
    if ($loc -match '^T2 ') { $ff.Result = $t2[$n - 1]; $count++; continue }
    if ($loc -notmatch '^T3 r\d+ c(\d)$') { continue }
    $col = [int]$Matches[1]
    if ($sub -eq '' -or $skip -contains $sub) { continue }
    $f = @(Get-ChildItem $Shots | Where-Object { $_.Name -match ('^' + [regex]::Escape($sub) + '[a-z]?\.png$') } | Sort-Object Name | ForEach-Object { $_.BaseName })
    if ($f.Count -eq 0) { continue }
    $att[$sub] = $(if ($f.Count -eq 1) { $f[0] } else { $f[0] + '-' + $f[-1] })
    if ($col -eq 5 -and $type -eq 83) { $ff.DropDown.Value = 2; $count++ }
    elseif ($col -eq 5 -and $type -eq 70) { $ff.Result = $att[$sub]; $count++ }
    elseif ($col -eq 6 -and $type -eq 83) { $ff.DropDown.Value = 2; $count++ }
  }
  # Final check (Mason 2026-12-03): every executable substep has a P/F or IS/IS NOT dropdown or an Attachment # field in Table 3 c5/c6; rows with no such field (e.g. Close-DTB1 4.3/5.8/6.8, greyed out) are not executable and are fine. List the ones still unset so none is missed (FD 1.6/3.3/3.6/5.1 were missed on 2026-12-03).
  $unset = @()
  foreach ($line in (Get-Content $Map | Select-Object -Skip 1)) {
    $p = $line.Split('|'); $n = [int]$p[0]; $type = [int]($p[1] -replace 't=', ''); $loc = $p[2]; $sub = ($p[3] -replace 'sub=', '')
    if ($loc -notmatch '^T3 r\d+ c[56]$' -or $sub -eq '') { continue }
    $ff = $d.FormFields.Item($n)
    if (($type -eq 83 -and $ff.DropDown.Value -le 1) -or ($type -eq 70 -and $ff.Result.Trim() -eq '')) { $unset += "$sub (field $n, $loc)" }
  }
  $d.Protect(2, $true, '')
  $d.Save(); $d.Close([ref]0)
} finally { $w.Quit() }
"filled $count fields -> $Dst"
if ($unset.Count) { "UNSET executable fields (check each: skipped on purpose, or missed?):"; $unset | ForEach-Object { "  $_" } } else { "no unset executable fields" }
$att.GetEnumerator() | Sort-Object Name | ForEach-Object { "$($_.Name) -> $($_.Value)" }
