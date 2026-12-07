# Project timing log (how long each phase takes)

Purpose: running record of how long each phase of a ROBAR requirement project takes, so averages and estimates come from real numbers. One row per phase per project. Mason asked for this on 2026-12-03.

**Two numbers per row.** *Active* = time Claude was working with no gap over 15 min between transcript events (includes waits on runs, excludes Mason being away or reviewing). *Wall* = clock time from the first to the last message of the phase (includes Mason's review, breaks, overnight pauses). Use Active for effort estimates, Wall for "when will it be done" estimates. Runs timed live with `timing_mark.js` are marked **timed** (exact); everything else is **reconstructed** from session transcript timestamps (accuracy about +/- 10 %).

Reconstruct with: `node scripts\transcript_active_time.js <transcript.jsonl> "name|startZ|endZ" ...` (UTC times; Mason is UTC-5). Transcripts: C:\Users\Mason\.claude\projects\C--DB-Copies-703-20198\<session>.jsonl.

## Log

### 20261116-001 FDM Phase II + 20261116-002 CM Phase III (Read Only), release 7.0.3.20708, 2026-11-17 to 2026-12-03

| # | Phase | Dates | Active | Wall | Method | Notes |
|---|---|---|---|---|---|---|
| 0 | Requirements review (both projects) + findings workbook | 11-17 | 0h 16 | 1h 21 | reconstructed | 12:58-14:19Z; most of the wall time was waiting on Mason/Heather; counts toward the project total |
| 1 | Update FD script (FD_BasicFunctions-1.1, new Scenario 5, Date column removed) | 11-17 (+ ~15 min of small follow-ups 11-30, 12-01 test plan, 12-03 reworded) | 0h 50 (about 1h 05 with follow-ups) | 1h 15 | reconstructed | includes highlighted twin, verify, plan row edit |
| 2a | CM: 7 script copies (superseded approach) + review and fixes | 11-17 | 1h 05 | 3h 09 | reconstructed | later replaced by one script |
| 2b | CM: standardization (variable grouping, DTB1, fonts, twins) | 11-30 | 2h 32 | 2h 47 | reconstructed | rules apply to every future script |
| 2c | CM: code review of each script vs source, one at a time | 11-30 | 1h 35 | 1h 36 | reconstructed | |
| 2d | CM: FRS coverage matrix, F.1.3 scenario, first test data | 11-30 | 1h 16 | 1h 18 | reconstructed | |
| 2e | CM_ReadOnly-1.39 (the consolidated script) + review rounds | 12-01 | 1h 33 | 4h 12 | reconstructed | build about 45 min, rest = review/fix rounds |
| 2f | Test-data/user-variable plan, test plan rows (CM + FD) | 12-01 | 0h 56 | 1h 29 | reconstructed | |
| 3 | Informal testing (33 tests, both projects) + report | 12-02 | 1h 07 | 1h 17 | reconstructed | specs written, run, report built; +~10 min 12-03 for the empty-value probe |
| 4a | Dry run pass 1 (data prep, specs, headless x5, headed, docs) | 12-02 to 12-03 | 2h 13 | 4h 31 | reconstructed | Mason away overnight; CM timed: setup 0:47, testing 41:52, docs 3:02 |
| 4b | Dry run redo with live SSMS SQL captures + Mason's review | 12-03 | 1h 45 | 1h 46 | reconstructed + timed | CM timed total 14:24, FD timed total 11:29 (setup 1:43, testing 8:48, docs 0:40) |
| 5a | Official validation run on VAL703 (both scripts, docs) | 12-03 | 0h 42 | 0h 42 | **timed** | setup 20:34, testing 16:52, docs 4:12, total 41:38 |
| 5b | After the run: fixes, Release Notes rows, email draft | 12-03 | 0h 27 | 3h 12 | reconstructed | wall includes Mason reviewing and sending |

**Roll-ups for this project (active):** requirements review 16 min (1 h 21 wall); FD script about 1 h; CM script 1.5 h for the consolidated script alone, about 8 h including the 7-script path that was superseded; informal testing about 1 h 10; dry run about 4 h total (about 6 h 15 wall); official validation 42 min (about 1 h 10 with post-run work); everything from requirements review to release about 16 h 15 active, requirements review included (the review's wall time was 1 h 21, so wall time for the whole project is longer by that wait).

## Averages

Only one project logged so far, so the averages equal that project. Add a row set per project and recompute here.

| Phase | n | Average active | Average wall |
|---|---|---|---|
| Requirements review (2 projects, 9 requirements) | 1 | ~16 min | ~1 h 20 |
| Script update (existing script, new scenario) | 1 | ~1 h | ~1 h 15 |
| New or consolidated script (CM_ReadOnly-1.39) | 1 | ~1 h 30 | ~4 h |
| Informal testing (33 tests) | 1 | ~1 h 10 | ~1 h 20 |
| Dry run, per project (two scripts) | 1 | ~4 h | ~6 h 15 |
| Official validation run, per script pair | 1 | 42 min | 42 min |

Scale hints (for estimating the next project): FD script 66 substeps, CM_ReadOnly-1.39 25 substeps (SQL pages make a substep slow: about 8 min per script per SQL redo). Dry-run time was dominated by learning (data prep, headless reruns, SQL capture method); the official run needed none of that.

## How to keep this up to date

At the end of each phase (script built, informal testing done, dry run done, official run done, release notes done) append a row with Active, Wall and Method. Official/dry runs: use the `timing_mark.js` report numbers (timed). Everything else: run `transcript_active_time.js`. Update the Averages table with the new n.
