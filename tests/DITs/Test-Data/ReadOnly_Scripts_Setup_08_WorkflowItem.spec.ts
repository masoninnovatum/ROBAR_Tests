// Read Only dry runs, step 8: ITM3 of IM_CreateNewItem-1.26 = "an unapproved effective item associated with an open workflow (Document Owner = Workflow)": CLROCNI3W (Carton Label, template A1SuperTemplate: Send to Workflow makes a PDF and the headless CLROTpl* copies have no label characteristics, so their PDF fails),
// submitted through Campaign Manager's "Send to Workflow" bulk action with the CL fixture preset CLAPIWFPreset01 (one step, user seed user, no notifications). The workflow stays OPEN on purpose.
import { test, expect } from '@playwright/test';
import { CLAPIWFPreset01, CLROCNI3W, STD_LABEL_TYPE, STD_TEMPLATE } from '../../support/fixtures';
import { execFileSync } from 'child_process';
import * as cm from '../../support/campaign-manager';
import { DB_NAME, DB_SERVER } from '../../API/api-fixtures';

test.use({ actionTimeout: 20_000 });

const ITEM = CLROCNI3W;
const LT = STD_LABEL_TYPE;
const TPL = process.env.RO_SOURCE_TEMPLATE ?? STD_TEMPLATE; // VAL703: A1Template
const PRESET = process.env.RO_WF_PRESET ?? CLAPIWFPreset01; // VAL703: CLExpPre917560 (one step, seed user, no notifications)

function owner(): string {
  const q = `SET NOCOUNT ON; SELECT ISNULL(DocumentOwner,'') + ':' + ISNULL(ApprovedBy,'') FROM Items WHERE ItemNumber='${ITEM}' AND LabelType='${LT}'`;
  return execFileSync('sqlcmd', ['-E', '-S', DB_SERVER, '-d', DB_NAME, '-W', '-h', '-1', '-Q', q], { encoding: 'utf8' }).trim();
}

test('ReadOnly_Setup_08: CLROCNI3 in an open workflow', async ({ page }) => {
  test.setTimeout(600_000);
  if (/^workflow:/i.test(owner())) { console.log(`${ITEM} already in a workflow`); return; }
  const cmFrame = await cm.openCampaignManager(page);
  await cmFrame.click('#btnCreateNew');
  await cmFrame.waitForSelector('#txtItemNumber', { state: 'visible' });
  await cmFrame.fill('#txtItemNumber', ITEM);
  await cmFrame.selectOption('#ddlLabelType', LT);
  await cmFrame.click('.ui-dialog-buttonpane button:has-text("Submit")');
  const { findFrame } = await import('../../support/robar');
  const editFrame = await findFrame(page, 'items/edit');
  await editFrame.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(1000);
  await editFrame.selectOption('select[name="txtTemplateName"]', TPL);
  await editFrame.fill('input[name="txtDescription"]', 'Read Only dry run data (do not delete)');
  await editFrame.click('button:has-text("Save")');
  await page.waitForTimeout(2000);

  const gridFrame = await cm.backToGrid(page, editFrame);
  await cm.retrieveAndSelectItem(page, gridFrame, ITEM);
  await cm.startBulkAction(page, gridFrame, 'WorkFlowSendTo');
  await gridFrame.fill('#txtDescription', 'Read Only dry run data: open workflow for CLROCNI3');
  await gridFrame.fill('#txtComments', 'Open workflow kept on purpose (IM_CreateNewItem ITM3)');
  await Promise.all([
    page.waitForResponse((r) => r.url().includes('/WorkFlowSendTo/GetWorkflowSteps'), { timeout: 10_000 }),
    gridFrame.selectOption('#drpPreset', { label: PRESET }),
  ]);
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/WorkFlowSendTo/SubmitJob'), { timeout: 15_000 }),
    gridFrame.click('#btnSubmit'),
  ]);
  const body = await response.json();
  expect(body.Success, `SubmitJob failed: ${JSON.stringify(body)}`).toBe(true);
  await page.waitForTimeout(8000);
  const o = owner();
  console.log(`${ITEM} DocumentOwner:ApprovedBy = ${o}`);
  expect(o.toLowerCase()).toMatch(/^workflow:/);
});
