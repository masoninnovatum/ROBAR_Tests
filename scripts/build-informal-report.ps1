# Builds the informal test report (Word) from runs\Informal_2026-12-02\results.jsonl + shots\*.png. Word COM only (no python / pandoc on this machine).
# Top: a plain list of every test. Below: one expanded block per test (what was done, expected, what happened, result) with its screenshots beside it.
param(
  [string]$Runs = 'C:\Users\Mason\ROBAR_Tests\runs\Informal_2026-12-02',
  [string]$Out = 'C:\DB_Copies\703_20198\Script_Updates\Informal_Testing\Informal_Test_Report_ReadOnly_2026-12-02.docx',
  [string]$NotesFile = ''
)
$ErrorActionPreference = 'Stop'
$recs = Get-Content (Join-Path $Runs 'results.jsonl') -Encoding UTF8 | Where-Object { $_.Trim() } | ForEach-Object { $_ | ConvertFrom-Json }
# keep the LAST record per id (a test can be re-run)
$byId = @{}; foreach ($r in $recs) { if ($r.result -ne 'Could not complete' -or -not $byId.ContainsKey($r.id)) { $byId[$r.id] = $r } }
function Sort-Key($id) { $p = $id -split '-'; '{0}{1:D3}' -f $p[0], [int]$p[1] }
$tests = $byId.Values | Sort-Object { if ($_.area -eq 'Field Definitions') { 0 } else { 1 } }, { Sort-Key $_.id }

New-Item -ItemType Directory -Force -Path (Split-Path $Out) | Out-Null
$word = New-Object -ComObject Word.Application
$word.Visible = $false; $word.DisplayAlerts = 0
$doc = $word.Documents.Add()
$doc.PageSetup.Orientation = 1   # landscape
$doc.PageSetup.LeftMargin = 40; $doc.PageSetup.RightMargin = 40; $doc.PageSetup.TopMargin = 45; $doc.PageSetup.BottomMargin = 45
$doc.Styles.Item('Normal').Font.Name = 'Calibri'; $doc.Styles.Item('Normal').Font.Size = 10.5
$doc.Styles.Item('Normal').ParagraphFormat.SpaceAfter = 4
foreach ($h in 1, 2) { $s = $doc.Styles.Item("Heading $h"); $s.Font.Name = 'Calibri'; $s.Font.Color = 0x5B3A1F }

function Add-Para($text, $style = 'Normal', $bold = $false, $size = 0) {
  $p = $doc.Content.Paragraphs.Add()
  $p.Range.Text = $text
  $p.Style = $style
  $p.Range.Font.Bold = [int]$bold
  if ($size -gt 0) { $p.Range.Font.Size = $size }
  $p.Range.InsertParagraphAfter()
  return $p
}
function Color-For($result) {
  switch ($result) { 'Pass' { 0x2E7D32 } 'Observation' { 0x0077B8 } 'Issue' { 0x2B2BC0 } default { 0x606060 } }   # BGR
}
function Shade-For($result) {
  switch ($result) { 'Pass' { 0xDCF0DC } 'Observation' { 0xCCE9FF } 'Issue' { 0xD6D6F8 } default { 0xE6E6E6 } }
}
function End-Range { $r = $doc.Content; $r.Collapse(0); return $r }

# ---------------- Title
$t = $doc.Content.Paragraphs.Add(); $t.Range.Text = 'Informal Testing: Read Only Fields'; $t.Style = 'Title'; $t.Range.InsertParagraphAfter()
[void](Add-Para 'Field Definitions Management Phase II (project 20261116-001) and Campaign Manager Phase III (project 20261116-002)' 'Subtitle')
$counts = $tests | Group-Object result | ForEach-Object { "$($_.Count) $($_.Name)" }
[void](Add-Para ("Environment: TST703 (http://vmsrvtst703/innovatum/WebMenu/), tested on 2026-12-02 with the newly installed build. Informal testing before the formal dry runs: positive, negative, regression and exploratory tests. " + $tests.Count + ' tests: ' + ($counts -join ', ') + '.'))
[void](Add-Para 'How to read this document: Part 1 is the plain list of every test with its result. Part 2 repeats each test with what was done, what was expected, what happened and the key screenshots, so you can scroll down for proof of any test. Click a test ID in Part 1 to jump to its details.')

# ---------------- Part 1: list
$h = $doc.Content.Paragraphs.Add(); $h.Range.Text = 'Part 1. All tests performed'; $h.Style = 'Heading 1'; $h.Range.InsertParagraphAfter()
$tbl = $doc.Tables.Add((End-Range), $tests.Count + 1, 4)
$tbl.Borders.Enable = 1
$tbl.Range.Font.Size = 10
$hdr = 'ID', 'Type of test', 'What was tested', 'Result'
for ($c = 0; $c -lt 4; $c++) { $cell = $tbl.Cell(1, $c + 1); $cell.Range.Text = $hdr[$c]; $cell.Range.Font.Bold = 1; $cell.Shading.BackgroundPatternColor = 0xE8D8C8 }
$tbl.Rows.Item(1).HeadingFormat = -1
$tbl.PreferredWidthType = 2; $tbl.PreferredWidth = 100
$tbl.Columns.Item(1).PreferredWidthType = 2; $tbl.Columns.Item(1).PreferredWidth = 7
$tbl.Columns.Item(2).PreferredWidthType = 2; $tbl.Columns.Item(2).PreferredWidth = 14
$tbl.Columns.Item(3).PreferredWidthType = 2; $tbl.Columns.Item(3).PreferredWidth = 67
$tbl.Columns.Item(4).PreferredWidthType = 2; $tbl.Columns.Item(4).PreferredWidth = 12
$row = 2
$lastArea = ''
foreach ($x in $tests) {
  $tbl.Cell($row, 1).Range.Text = $x.id
  $tbl.Cell($row, 2).Range.Text = $x.kind
  $tbl.Cell($row, 3).Range.Text = $x.title
  $tbl.Cell($row, 4).Range.Text = $x.result
  $tbl.Cell($row, 4).Range.Font.Bold = 1
  $tbl.Cell($row, 4).Shading.BackgroundPatternColor = (Shade-For $x.result)
  $row++
}
# hyperlinks added after the details exist (bookmarks)
$doc.Content.InsertParagraphAfter()

# ---------------- Optional findings
if ($NotesFile -and (Test-Path $NotesFile)) {
  $h = $doc.Content.Paragraphs.Add(); $h.Range.Text = 'What the tests found'; $h.Style = 'Heading 2'; $h.Range.InsertParagraphAfter()
  foreach ($line in (Get-Content $NotesFile -Encoding UTF8)) { if ($line.Trim()) { [void](Add-Para $line) } }
}

# ---------------- Part 2: details
$doc.Content.InsertParagraphAfter()
$br = End-Range; $br.InsertBreak(7)   # page break
$h = $doc.Content.Paragraphs.Add(); $h.Range.Text = 'Part 2. Test details and screenshots'; $h.Style = 'Heading 1'; $h.Range.InsertParagraphAfter()
[void](Add-Para 'Screenshots are taken from the application window (the address bar is not part of the capture). Where a test checks the database, the check was read-only.')

$area = ''
foreach ($x in $tests) {
  if ($x.area -ne $area) {
    $area = $x.area
    $h = $doc.Content.Paragraphs.Add(); $h.Range.Text = $area; $h.Style = 'Heading 2'; $h.Range.InsertParagraphAfter()
  }
  $hp = $doc.Content.Paragraphs.Add(); $hp.Range.Text = "$($x.id): $($x.title)"; $hp.Style = 'Heading 3'
  $hp.Range.Font.Name = 'Calibri'; $hp.Range.Font.Size = 12; $hp.Range.Font.Color = 0x5B3A1F; $hp.KeepWithNext = -1
  [void]$doc.Bookmarks.Add(($x.id -replace '-', '_'), $hp.Range)
  $hp.Range.InsertParagraphAfter()

  $d = $doc.Tables.Add((End-Range), 1, 2)
  $d.Borders.Enable = 1
  $d.AllowAutoFit = $false
  $d.Rows.Item(1).AllowBreakAcrossPages = -1
  $d.PreferredWidthType = 3; $d.PreferredWidth = 530
  $d.Columns.Item(1).Width = 205; $d.Columns.Item(2).Width = 325
  $left = $d.Cell(1, 1).Range
  $lines = New-Object System.Collections.Generic.List[string]
  $lines.Add("Type: $($x.kind)")
  if ($x.req) { $lines.Add("Requirement: $($x.req)") }
  $lines.Add('')
  $lines.Add('What we did'); $lines.Add($x.did); $lines.Add('')
  $lines.Add('What we expected'); $lines.Add($x.expected); $lines.Add('')
  $lines.Add('What happened')
  foreach ($f in $x.found) { $lines.Add('- ' + $f) }
  $lines.Add('')
  $lines.Add("Result: $($x.result)")
  $left.Text = ($lines -join "`r")
  $left.Font.Size = 9.5
  # bold the labels and colour the result line
  foreach ($p in $d.Cell(1, 1).Range.Paragraphs) {
    $txt = $p.Range.Text.Trim()
    if ($txt -in 'What we did', 'What we expected', 'What happened') { $p.Range.Font.Bold = 1; $p.Range.Font.Color = 0x5B3A1F }
    elseif ($txt -like 'Result:*') { $p.Range.Font.Bold = 1; $p.Range.Font.Size = 11; $p.Range.Font.Color = (Color-For $x.result) }
    elseif ($txt -like '- PROBLEM:*') { $p.Range.Font.Color = 0x2B2BC0; $p.Range.Font.Bold = 1 }
  }
  $cell = $d.Cell(1, 2)
  $first = $true
  foreach ($s in $x.shots) {
    $png = Join-Path (Join-Path $Runs 'shots') $s.file
    if (-not (Test-Path $png)) { continue }
    $rng = $cell.Range; $rng.MoveEnd(1, -1) | Out-Null; $rng.Collapse(0)
    if (-not $first) { $rng.InsertParagraphAfter(); $rng = $cell.Range; $rng.MoveEnd(1, -1) | Out-Null; $rng.Collapse(0) }
    $pic = $cell.Range.InlineShapes.AddPicture($png, $false, $true, $rng)
    $pic.LockAspectRatio = -1; $pic.Width = 315
    $rng = $cell.Range; $rng.MoveEnd(1, -1) | Out-Null; $rng.Collapse(0)
    $rng.InsertAfter("`r" + $s.caption)
    $lp = $cell.Range.Paragraphs.Item($cell.Range.Paragraphs.Count).Range
    $lp.Font.Size = 8.5; $lp.Font.Italic = 1
    $first = $false
  }
  if ($x.shots.Count -eq 0) { $cell.Range.Text = '(no screenshot for this test)' }
  $d.Cell(1, 1).Shading.BackgroundPatternColor = (Shade-For $x.result) -band 0xFFFFFF
  $d.Cell(1, 1).Shading.BackgroundPatternColor = 0xF7F7F7
  $doc.Content.InsertParagraphAfter()
}

# ---------------- hyperlinks from the list to the details
$row = 2
foreach ($x in $tests) {
  $r = $tbl.Cell($row, 1).Range; $r.MoveEnd(1, -1) | Out-Null
  [void]$doc.Hyperlinks.Add($r, '', ($x.id -replace '-', '_'), "Go to the details of $($x.id)", $x.id)
  $row++
}

# footer with page numbers
$sec = $doc.Sections.Item(1)
$ft = $sec.Footers.Item(1).Range
$ft.Text = 'Informal testing: Read Only fields, TST703, 2026-12-02. Page '
$ft.Collapse(0); [void]$doc.Fields.Add($ft, 33)

$doc.SaveAs([ref]$Out, [ref]16)
$doc.Close([ref]$false); $word.Quit()
Write-Output "Saved $Out"
