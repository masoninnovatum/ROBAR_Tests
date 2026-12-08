// Central ROBAR login/config, loaded from environment variables so credentials never live in
// source. Copy .env.example to .env and fill in real values -- .env is gitignored, never commit it.

try {
  process.loadEnvFile();
} catch {
  // .env is optional locally (e.g. CI supplies real env vars directly instead).
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable ${name}. Copy .env.example to .env and fill it in.`);
  }
  return value;
}

export const ROBAR = {
  name: 'Innovatum Web Menu (ROBAR)',
  url: requireEnv('ROBAR_BASE_URL'),
  username: requireEnv('ROBAR_USERNAME'),
  password: requireEnv('ROBAR_PASSWORD'),
  // Optional. When unset, tests that create a template generate a random name themselves instead.
  templateName: process.env.ROBAR_TEMPLATE_NAME || undefined,
  // Folder of existing .btw files tests can pick from for "browse for an existing template" flows
  // (e.g. Replace Template). Defaults to Mason's local template library.
  btwLibraryDir:
    process.env.ROBAR_BTW_LIBRARY_DIR ||
    String.raw`C:\Users\Mason\OneDrive - Innovatum, Inc\Desktop\Attachments and Upload Files\Templates`,
  // Optional. Name (with or without .btw) of a specific file in btwLibraryDir to use. When unset,
  // the newest-modified .btw file in that folder is used instead.
  btwFile: process.env.ROBAR_BTW_FILE || undefined,
  // Master Data Management schema to use for tests that create/edit master data records. Defaults
  // to "RobarMasterData", a pre-existing test schema in this environment.
  mdmSchema: process.env.ROBAR_MDM_SCHEMA || 'RobarMasterData',
  // Optional. Fixed Master Data item number for the "New Record" test. Leave unset/commented to
  // generate a random "MBMDMNNNNN" item number each run (default behavior), matching how template
  // and item names are generated elsewhere in this suite.
  mdmItemNumber: process.env.ROBAR_MDM_ITEM_NUMBER || undefined,
  // Names of the EXISTING records every spec relies on (never created by a spec). Each can be overridden in .env for an environment where it is called
  // something else; tests/support/fixtures.ts is the only place the specs read them from.
  data: {
    labelType: process.env.ROBAR_LABEL_TYPE || 'Carton Label', // the standard label type holding the CL* items
    template: process.env.ROBAR_TEMPLATE || 'A1SuperTemplate', // approved template the item-creating specs use
    plainTemplate: process.env.ROBAR_TEMPLATE_PLAIN || 'A1Template', // second, plain approved template
    fieldDefsLabelType: process.env.ROBAR_FD_LABEL_TYPE || 'MBLT1', // label type whose captions / sharenames the Field Definitions specs edit and restore
    presetRobarOnly: process.env.ROBAR_PRESET_ROBAR_ONLY || 'ROBAR Only', // seeded workflow preset (never edited)
    presetMb1: process.env.ROBAR_PRESET_MB1 || 'MBPreset1', // seeded workflow preset (never edited)
    printEntityDefault: process.env.ROBAR_ENTITY_DEFAULT || 'ROBAR', // the default Print Entity
    printEntityOther: process.env.ROBAR_ENTITY_OTHER || 'England', // a second Print Entity
  },
  // Test email inboxes (Gmail) for email-related tests, from ROBAR_TEST_EMAIL_N /
  // ROBAR_TEST_EMAIL_PASSWORD_N (N = 1..4). Slots with no email set are skipped.
  testInboxes: [1, 2, 3, 4].flatMap((n) => {
    const email = process.env[`ROBAR_TEST_EMAIL_${n}`];
    return email ? [{ email, password: process.env[`ROBAR_TEST_EMAIL_PASSWORD_${n}`] || '' }] : [];
  }),
};
