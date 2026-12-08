// The MB test fixtures the security-gating and multi-user specs log in as. The seed user (ROBAR_USERNAME in .env, exported as USERNAME from ./robar) is the
// user for every ordinary test; these are the restricted accounts that exist only to prove what a user WITHOUT a process cannot do.
// Rules (docs/agents, memory "MB/CL security scope"): only MB* / CL* users and groups may have their security edited; the group is restored in `finally`.
// The Password Management fixtures (CLPR*) live in tests/Password-Management/pr-fixtures.ts; the Read Only (CLRO*) and API (CLAPI*) data stays with its own specs.

/** Restricted login user: group MB_LOGIN_GROUP, normally holding only Login_WebMenu. */
export const MB_LOGIN_USER = 'MBPWLogin01';
/** Group of MB_LOGIN_USER. Specs set its processes for a run and restore it afterwards. */
export const MB_LOGIN_GROUP = 'MBPWLoginGrp';

/** Spare MB users used as extra workflow step users / second voters. */
export const MB_USER1 = 'MBUser1';
export const MB_USER2 = 'MBUser2';
export const MB_USER3 = 'MBUser3';
export const MB_USER4 = 'MBUser4';
export const MB_USER5 = 'MBUser5';
