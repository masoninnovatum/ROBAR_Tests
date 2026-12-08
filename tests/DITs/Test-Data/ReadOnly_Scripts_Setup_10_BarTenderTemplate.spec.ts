// Read Only dry runs, step 10 (HEADED: real mouse + BarTender through Sentinel/FlaUI): creates and approves the template CLROTplITR1 on label type CLROLtP1 with a text object bound to the data source I_u1
// (the sharename of FLD1 = field u1 "User Defined 1" of CM_ItemTranslation-1.14). Same proven flow as Create_Approved_Template_and_Item.spec.ts Part 1; a BarTender-made template has working label characteristics (PDF / Show Sample).
// Idempotent: skipped when the template already exists (read-only sqlcmd check). Items on it are created by ReadOnly_Scripts_Setup_07_Items.spec.ts (headless).

import { test, expect } from '@playwright/test';
import { CLROLtP1, CLROTplITR1 } from '../../support/fixtures';
import type { Frame } from '@playwright/test';
import { login, openMenuItem, findFrame, USERNAME, PASSWORD } from '../../support/robar';
import * as flaui from '../../../scripts/flaui_bridge';
import * as bartender from '../../support/bartender';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { execFileSync } from 'child_process';

const execFileAsync = promisify(execFile);

async function findProcessIdByName(name: string): Promise<number | undefined> {
  try {
    const { stdout } = await execFileAsync('powershell.exe', [
      '-NoProfile',
      '-Command',
      `(Get-Process -Name '${name}' -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Id)`,
    ]);
    const pid = parseInt(stdout.trim(), 10);
    return Number.isFinite(pid) ? pid : undefined;
  } catch {
    return undefined;
  }
}

// Delegates to the shared helper (Alt unlock + AttachThreadInput + TOPMOST toggle); the old local copy below no longer works while another app (Claude desktop) has focus (2026-11-11).
function bringWindowToForeground(pid: number): Promise<void> {
  return bartender.bringWindowToForeground(pid);
}
async function bringWindowToForegroundLegacyUnused(pid: number): Promise<void> {
  await execFileAsync('powershell.exe', [
    '-NoProfile',
    '-Command',
    `
    Add-Type @"
    using System;
    using System.Runtime.InteropServices;
    public class FgWin {
      [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
      [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
    }
"@ -ErrorAction SilentlyContinue
    $p = Get-Process -Id ${pid} -ErrorAction SilentlyContinue
    if ($p -and $p.MainWindowHandle -ne [IntPtr]::Zero) {
      [FgWin]::ShowWindow($p.MainWindowHandle, 9) | Out-Null
      [FgWin]::SetForegroundWindow($p.MainWindowHandle) | Out-Null
    }
    `,
  ]).catch(() => {});
}

test.use({ headless: false });

test('ReadOnly_Setup_10: create and approve the BarTender template CLROTplITR1 for CM_ItemTranslation', async ({ page }, testInfo) => {
  test.setTimeout(600_000);

  await login(page);

  const templateName = CLROTplITR1;
  if (execFileSync('sqlcmd', ['-E', '-S', 'db01', '-d', 'ROBARTST703', '-W', '-h', '-1', '-Q', `SET NOCOUNT ON; SELECT COUNT(*) FROM Labels WHERE LabelName='${CLROTplITR1}' AND ApprovedBy<>''`], { encoding: 'utf8' }).trim() !== '0') { console.log(`${CLROTplITR1} already approved: nothing to do`); return; }

  await test.step('Part 1: create and approve the template (Template Management)', async () => {
    await openMenuItem(page, 'Template Management');
    const frame = await findFrame(page, 'TemplateManagement');

    await frame.click('#drpMainActions');
    await page.waitForTimeout(500);
    await frame.click('#actCreateTemplate', { force: true });
    await page.waitForTimeout(1000);

    await frame.fill('#txtTemplateName', templateName);
    await frame.fill('#txtDescription', 'Read Only dry runs: Item Translation template (do not delete)');
    await frame.selectOption('#ddlLabelType', { value: CLROLtP1 });
    await frame.setInputFiles('#newFileInput', String.raw`\\vmsrvtst703\BaseTemplates\NewTemplate.btw`);
    await page.waitForTimeout(500);

    const [createResponse, tokenResponse] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/TemplateManagement/CreateNewTemplate'), { timeout: 15_000 }),
      page.waitForResponse((r) => r.url().includes('/TemplateManagement/GetFileToken'), { timeout: 20_000 }),
      frame.locator('button:has-text("Submit"):visible').first().click({ force: true }),
    ]);

    const createBody = await createResponse.json();
    const tokenBody = await tokenResponse.json();
    expect(createBody.Success, `CreateNewTemplate failed: ${JSON.stringify(createBody)}`).toBe(true);
    expect(tokenBody.Token, `GetFileToken returned no token: ${JSON.stringify(tokenBody)}`).toBeTruthy();

    const browserPid = await test.step('resolve Playwright\'s own browser process id', async () => {
      const pageTitle = await page.title();
      const candidates = await flaui.listProcesses('chrom');
      const browserProcess = candidates.find(
        (p: { mainWindowTitle: string }) => p.mainWindowTitle.includes(pageTitle) && p.mainWindowTitle.includes('for Testing')
      );
      if (!browserProcess) {
        throw new Error(`Could not find Playwright's own browser process (looked for a "chrome ... for Testing" window titled "${pageTitle}")`);
      }
      return browserProcess.pid;
    });

    await test.step('confirm the native "Open SentinelLauncher?" prompt', async () => {
      let confirmed = false;
      for (let attempt = 0; attempt < 30 && !confirmed; attempt++) {
        await bringWindowToForeground(browserPid);
        await page.waitForTimeout(200);
        await flaui.clickAt({ processId: browserPid, name: 'Open SentinelLauncher', offsetX: 20, offsetY: 14 });
        await page.waitForTimeout(300);
        const tree = await flaui.dumpTree({ processId: browserPid, maxDepth: 20 }).catch((e: unknown) => ({ error: String(e) }));
        const treeStr = typeof tree === 'string' ? tree : JSON.stringify(tree);
        if (!/Open SentinelLauncher\?/.test(treeStr)) {
          confirmed = true;
        } else {
          await page.waitForTimeout(500);
        }
      }
      if (!confirmed) {
        throw new Error('Never confirmed the "Open SentinelLauncher?" prompt closed after repeated foreground+click attempts.');
      }
    });

    const bartenderPid = await test.step('find the BarTender process Sentinel launches', async () => {
      let found: number | undefined;
      for (let attempt = 0; attempt < 90 && !found; attempt++) {
        await page.waitForTimeout(1000);
        found = await findProcessIdByName('Innovatum.Sentinel.Plugin.BarTenderEdit');
      }
      if (!found) {
        throw new Error('BarTender/Sentinel process never appeared after confirming the launch prompt.');
      }
      return found;
    });

    async function untilValue<T extends { error?: string }>(
      description: string,
      action: () => Promise<T>,
      { attempts = 30, delayMs = 1000 }: { attempts?: number; delayMs?: number } = {}
    ): Promise<T> {
      let lastError: string | undefined;
      for (let i = 0; i < attempts; i++) {
        const result = await action();
        if (!result.error) return result;
        lastError = result.error;
        await page.waitForTimeout(delayMs);
      }
      throw new Error(`Gave up after ${attempts} attempts: ${description}. Last error: ${lastError}`);
    }
    async function until(
      description: string,
      action: () => Promise<{ error?: string }>,
      opts?: { attempts?: number; delayMs?: number }
    ): Promise<void> {
      await untilValue(description, action, opts);
    }

    const keepAliveInterval = setInterval(() => {
      page.evaluate(() => {
        const w = window as unknown as { RefreshTimeout?: () => void };
        if (typeof w.RefreshTimeout === 'function') w.RefreshTimeout();
      }).catch(() => {});
    }, 120_000);

    await test.step('configure and approve the template in BarTender via FlaUI', async () => {
      await flaui.waitWindow({ processId: bartenderPid, title: 'Template Editor', timeoutSeconds: 60 });

      await until('wait for BarTender\'s toolbar to report ready (Text MenuItem enabled)', () =>
        flaui.getProperty({ processId: bartenderPid, name: 'Text', property: 'IsEnabled', controlType: 'MenuItem', retrySeconds: 150, expectValue: 'True' }),
        { attempts: 1 }
      );

      await until('click the "Text" object-creation MenuItem', () =>
        flaui.click({ processId: bartenderPid, name: 'Text', controlType: 'MenuItem', retrySeconds: 30 }),
        { attempts: 1 }
      );
      await page.waitForTimeout(300);
      await flaui.sendKeys({ keys: ['RETURN'] });

      const workspaceRect = await untilValue('read the Workspace canvas BoundingRectangle', () =>
        flaui.getProperty({ processId: bartenderPid, name: 'Workspace', property: 'BoundingRectangle' })
      );
      const centerX = Math.round(workspaceRect.value.Width / 2);
      const centerY = Math.round(workspaceRect.value.Height / 2);
      await until('drag to place the text object on the label', () =>
        flaui.drag({
          processId: bartenderPid,
          name: 'Workspace',
          fromOffsetX: centerX,
          fromOffsetY: centerY,
          toOffsetX: centerX + 100,
          toOffsetY: centerY + 30,
          retrySeconds: 30,
        }),
        { attempts: 1 }
      );

      await until('center the text object horizontally on the template', () =>
        flaui.click({ processId: bartenderPid, name: 'Center Horizontally On Template', retrySeconds: 30 }),
        { attempts: 1 }
      );
      await until('center the text object vertically on the template', () =>
        flaui.click({ processId: bartenderPid, name: 'Center Vertically On Template', retrySeconds: 30 }),
        { attempts: 1 }
      );

      await until('open the Edit menu', () =>
        flaui.click({ processId: bartenderPid, name: 'Edit', controlType: 'MenuItem', retrySeconds: 15 }),
        { attempts: 1 }
      );
      await until('click "Properties..." in the Edit menu', () =>
        flaui.click({ processId: bartenderPid, name: 'Properties...', retrySeconds: 30 }),
        { attempts: 1 }
      );

      const dataSourceName = 'I_u1';
      await until('open the Change Data Source Name Wizard', () =>
        flaui.click({ processId: bartenderPid, elementName: 'Text Properties', name: '<none>', automationId: '5109', retrySeconds: 30 }),
        { attempts: 1 }
      );
      await until('type the new data source name', () =>
        flaui.setText({
          processId: bartenderPid,
          elementName: 'Change Data Source Name Wizard',
          name: 'Name:',
          automationId: '2308',
          controlType: 'Edit',
          value: dataSourceName,
          retrySeconds: 30,
        }),
        { attempts: 1 }
      );
      await until('confirm the wizard with OK', () =>
        flaui.click({ processId: bartenderPid, elementName: 'Change Data Source Name Wizard', name: 'OK', automationId: '1', retrySeconds: 30 }),
        { attempts: 1 }
      );
      await until('close the Text Properties dialog', () =>
        flaui.click({ processId: bartenderPid, elementName: 'Text Properties', name: 'Close', automationId: '1', retrySeconds: 30 }),
        { attempts: 1 }
      );

      // Evidence: BarTender's View > Data Source Names overlay shows the sharename each text box is
      // bound to, right on the label. Attached to the Playwright report; the helper turns the
      // overlay back off afterwards.
      const dsnShot = testInfo.outputPath('template_data_source_names.png');
      await bartender.captureDataSourceNames(page, bartenderPid, dsnShot);
      await testInfo.attach('BarTender View > Data Source Names', { path: dsnShot, contentType: 'image/png' });

      await until('click Save', () =>
        flaui.click({ processId: bartenderPid, title: 'Template Editor', name: 'Save', automationId: 'btnSave', retrySeconds: 30 }),
        { attempts: 1 }
      );

      await until('click Approve', () =>
        flaui.click({ processId: bartenderPid, title: 'Template Editor', name: 'Approve', automationId: 'btnApprove', method: 'mouse' })
      );
      await page.waitForTimeout(1000);
      await until('fill User in the Signature Required dialog', () =>
        flaui.setText({ processId: bartenderPid, elementName: 'Signature Required', name: 'txtUser', automationId: 'txtUser', value: USERNAME, retrySeconds: 60, verify: true, method: 'win32' }),
        { attempts: 1 }
      );
      await until('fill Password in the Signature Required dialog', () =>
        flaui.setText({ processId: bartenderPid, elementName: 'Signature Required', name: 'txtPassword', automationId: 'txtPassword', value: PASSWORD, retrySeconds: 30, verify: true, method: 'win32' }),
        { attempts: 1 }
      );
      await until('submit the Signature Required dialog', () =>
        flaui.click({ processId: bartenderPid, elementName: 'Signature Required', name: 'Submit', automationId: 'btnSubmit', method: 'mouse' }),
        { attempts: 1 }
      );

      await until('click Close Tab on the Template Editor', () =>
        flaui.click({ processId: bartenderPid, title: 'Template Editor', name: 'Close Tab', automationId: 'btnCloseTab', method: 'mouse' })
      );
    });

    // Bounded explicitly (was frame.waitForLoadState('networkidle') with no timeout -- took ~559s
    // on one run; something on this grid keeps polling after the BarTender tab closes, so true
    // networkidle rarely settles quickly and a brief pause is all that's actually needed). Keep the
    // session keep-alive running through this wait, not just the BarTender step above -- this is
    // the one stretch that's actually slow enough to risk the session timing out.
    // Wait until BarTender and the Sentinel plugin have FULLY closed (not just the Close Tab click) and raise the browser --
    // otherwise Part 2's page can end up hidden behind a still-closing BarTender window (seen live 2026-10-04).
    expect(await bartender.waitForBartenderClosed(page), 'BarTender / Sentinel BarTenderEdit have closed').toBe(true);
    await frame.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});
    clearInterval(keepAliveInterval);
    await page.waitForTimeout(1000);

    await page.locator('li.ui-tabs-tab:has-text("Template Management") .ui-icon-close').click();
  });
});
