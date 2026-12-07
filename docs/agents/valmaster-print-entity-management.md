# ValMaster requirements - Print Entity - Print Entity Management (pulled 2026-12-07, READ-ONLY)

Source: Smartsheet "ValMaster - Innovatum" (3214043046537092), Module = `Print Entity - Print Entity Management`, 30 rows, none Customer Specific. Formal script: `PE_PrintEntityManagement` (all FRS rows below point at it). Sibling modules: `Print Entity - User Print Entity Management` (16 rows), `... - User Print Entity Update` (~50), `Print Entity - Printing / Lot Management / Print History Inquiry / Innoview` (see their own pulls).

## URS / TRS
- PE.161004.U.1 - new module Print Entity Management: search for, add and maintain Print Entity information.
- PE.161004.U.2 - maintain print entities from the Print Entity Management screen.
- PE.161004.F.1.1 (TRS) - table PRINTENTITY: Print Entity nvarchar(30) not null, Description nvarchar(255) not null, Active char(1) not null, LastTouchDateTime datetime not null (test case N/A).

## Page (PE_PrintEntityManagement)
- F.1.2 - one default entity `Robar` ships, active.
- F.1.3 - page only for users with `PE_View_PrintEntityMgmt`.
- F.1.4 - `PE_View_PrintEntityMgmt` is in MenuWebIntegration and controls the module icon.
- F.1.5 - filter by Column / Operator / Value.
- F.1.6 - add/remove several filters, AND / OR drop-down.
- F.1.7 - grid columns: Print Entity, Description, Active.
- F.1.8 - no results until Retrieve Data.
- F.1.9 - "No records to view" when nothing matches.
- F.1.10 - page counter bottom centre "Page X of Y".
- F.1.11 - record-count drop-down bottom centre, default 10, choices 10 / 20 / 30.
- F.1.12 - page view bottom right "View X - Y of Y".
- F.1.13 - Reset button clears criteria and grid.

## Maintain
- F.2.1 - add/edit only with `PE_Maintain_PrintEntity`.
- F.2.2 - Add (+) opens the Add/Edit dialog; Add disabled for unauthorized users.
- F.2.3 - dialog fields: Print Entity Name (text), Print Entity Description (text), Active (checkbox, NOT checked by default), Save, Cancel.
- F.2.4 - Save on add writes a PRINTENTITY record.
- F.2.5 - once created the name is no longer editable.
- F.2.6 - OBSOLETE (Save disabled after clicking Save).
- F.2.7 - duplicate (case-insensitive: ATLANTA = Atlanta): message "Print Entity already exists"; Save re-enabled.
- F.2.8 - blank name: "Field cannot be blank"; Save re-enabled.
- F.2.9 - Cancel closes the dialog, nothing saved.
- F.2.10 - double-click a row or select + Edit (pencil) icon: dialog with the name disabled.
- F.2.11 - Edit icon disabled for unauthorized users.
- F.2.12 - unauthorized double-click on a row: "User not authorized to edit. 'PE_Maintain_PrintEntity'".
- F.2.13 - only Description and Active are editable.
- F.2.14 - each add or edit inserts a row in X_PrintEntity (audit trail).
- F.2.15 - FUTURE: link to User Print Entity Management for users with `PE_View_UserPrintEntity` (not displayed for others).
