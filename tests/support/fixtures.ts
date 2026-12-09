// The names of everything the specs reuse or create, in one place. Specs import these; they never type a record name themselves.
//
//  1. EXISTING records (never created by a spec): label type, templates, schema, presets, print entities. Defaults live in seed.ts (`ROBAR.data`) and can be
//     overridden per environment in .env (ROBAR_LABEL_TYPE, ROBAR_TEMPLATE, ...).
//  2. Test users / groups: ./fixture-users.ts (MB*); Password Management users stay in tests/Password-Management/pr-fixtures.ts.
//  3. Names a spec CREATES: ./test-data.ts (prefix CL, legacy MB, testName()).

import { ROBAR } from '../../seed';

export const STD_LABEL_TYPE = ROBAR.data.labelType;
export const STD_TEMPLATE = ROBAR.data.template;
export const PLAIN_TEMPLATE = ROBAR.data.plainTemplate;
export const MD_SCHEMA = ROBAR.mdmSchema;
export const FD_LABEL_TYPE = ROBAR.data.fieldDefsLabelType;
export const PRESET_ROBAR_ONLY = ROBAR.data.presetRobarOnly;
export const PRESET_MB1 = ROBAR.data.presetMb1;
export const ENTITY_DEFAULT = ROBAR.data.printEntityDefault;
export const ENTITY_OTHER = ROBAR.data.printEntityOther;

// ---- fixed names and name prefixes used by the specs (the constant carries the same text; change the VALUE here to rename a record everywhere) ----
// "prefix": a spec appends a stamp to it (`X + stamp`) to create a new record.

// Read Only (CLRO*)
export const CLROAll01 = 'CLROAll01';
export const CLROAllGrp = 'CLROAllGrp';
export const CLROCIV1 = 'CLROCIV1';
export const CLROCIV2 = 'CLROCIV2';
export const CLROCNI2 = 'CLROCNI2';
export const CLROCNI3W = 'CLROCNI3W';
export const CLROCNI4 = 'CLROCNI4';
export const CLROCSN1 = 'CLROCSN1';
export const CLROCSN2 = 'CLROCSN2';
export const CLROCSN3 = 'CLROCSN3';
export const CLROEXI1 = 'CLROEXI1';
export const CLROEXI2 = 'CLROEXI2';
export const CLROEXI3 = 'CLROEXI3';
export const CLROEXI4 = 'CLROEXI4';
export const CLROITR1 = 'CLROITR1';
export const CLROITR2 = 'CLROITR2';
export const CLROITR3 = 'CLROITR3';
export const CLROITR4 = 'CLROITR4';
export const CLROLang = 'CLROLang';
export const CLROLtF1 = 'CLROLtF1';
export const CLROLtF2 = 'CLROLtF2';
export const CLROLtFD = 'CLROLtFD';
export const CLROLtP1 = 'CLROLtP1';
export const CLROLtP2 = 'CLROLtP2';
export const CLROMIU1 = 'CLROMIU1';
export const CLROMIU2 = 'CLROMIU2';
export const CLROMIU3 = 'CLROMIU3';
export const CLROMIU4 = 'CLROMIU4';
export const CLRONoEdit01 = 'CLRONoEdit01';
export const CLRONoEditGrp = 'CLRONoEditGrp';
export const CLRONoFdMaint01 = 'CLRONoFdMaint01';
export const CLRONoFdMaintGrp = 'CLRONoFdMaintGrp';
export const CLRONoLock01 = 'CLRONoLock01';
export const CLRONoLockGrp = 'CLRONoLockGrp';
export const CLRONoLtF101 = 'CLRONoLtF101';
export const CLRONoLtF1Grp = 'CLRONoLtF1Grp';
export const CLRONoLtFD01 = 'CLRONoLtFD01';
export const CLRONoLtFDGrp = 'CLRONoLtFDGrp';
export const CLRONoSaveAs01 = 'CLRONoSaveAs01';
export const CLRONoSaveAsGrp = 'CLRONoSaveAsGrp';
export const CLRONoTrans01 = 'CLRONoTrans01';
export const CLRONoTransGrp = 'CLRONoTransGrp';
export const CLRONoWebFd01 = 'CLRONoWebFd01';
export const CLRONoWebFdGrp = 'CLRONoWebFdGrp';
export const CLROSAN1 = 'CLROSAN1';
export const CLROSAN2 = 'CLROSAN2';
export const CLROTplITR1 = 'CLROTplITR1';
export const CLROTplP1a = 'CLROTplP1a';
export const CLROEdit = 'CLROEdit'; // prefix of the items Item_Edit_Read_Only_Field creates
export const CLROMiu = 'CLROMiu'; // prefix: Mass_Item_Update_Read_Only_Field
export const CLROApi = 'CLROApi'; // prefix: Items_API_Read_Only_Field
export const CLROTplP1b = 'CLROTplP1b';
export const CLROTplP2a = 'CLROTplP2a';
export const CLROTrans = 'CLROTrans';
export const CLROTrans1 = 'CLROTrans1';
export const CLROTrans3 = 'CLROTrans3';

// API (CLAPI*, CLNoSuch*)
export const CLAPI01 = 'CLAPI01';
export const CLAPIDLComplete01 = 'CLAPIDLComplete01';
export const CLAPIGrp = 'CLAPIGrp';
export const CLAPINoApi01 = 'CLAPINoApi01';
export const CLAPIUnknown01 = 'CLAPIUnknown01';
export const CLAPIWFItem01 = 'CLAPIWFItem01';
export const CLAPIWFPreset01 = 'CLAPIWFPreset01';
export const CLNoSuchEntity999 = 'CLNoSuchEntity999';
export const CLNoSuchPrinter = 'CLNoSuchPrinter';
export const CLNoSuchUser = 'CLNoSuchUser';

// Serialized printing (CLSer*)
export const CLSerCItm = 'CLSerCItm';
export const CLSerCTpl = 'CLSerCTpl';
export const CLSerIItm = 'CLSerIItm';
export const CLSerITpl = 'CLSerITpl';
export const CLSerITpl917248 = 'CLSerITpl917248';
export const CLSerItm = 'CLSerItm';
export const CLSerItm8455875 = 'CLSerItm8455875';
export const CLSerSItm = 'CLSerSItm';
export const CLSerSItm9785379 = 'CLSerSItm9785379';
export const CLSerSTpl = 'CLSerSTpl';
export const CLSerTpl = 'CLSerTpl';
export const CLSerTpl376733 = 'CLSerTpl376733';

// Batch Quantity (MBBQ*)
export const MBBQA8457561 = 'MBBQA8457561';
export const MBBQN = 'MBBQN';
export const MBBQN954324 = 'MBBQN954324';
export const MBBQN954324L = 'MBBQN954324L';

// Label Control (CLLC*)
export const CLLCAR = 'CLLCAR'; // prefix
export const CLLCCR = 'CLLCCR'; // prefix
export const CLLCEM = 'CLLCEM'; // prefix
export const CLLCLA = 'CLLCLA'; // prefix
export const CLLCLM = 'CLLCLM'; // prefix
export const CLLCMD = 'CLLCMD'; // prefix
export const CLLCMU = 'CLLCMU'; // prefix
export const CLLCPA = 'CLLCPA'; // prefix
export const CLLCRC = 'CLLCRC'; // prefix
export const CLLCRM = 'CLLCRM'; // prefix
export const CLLCUV = 'CLLCUV'; // prefix

// Master Data (CLMD*, MBMD*, MBGD*, CLGD*, MBNon*, MBItem*, MBExplore*, CLSchema*)
export const CLExtFilter = 'CLExtFilter';
export const CLGDMD = 'CLGDMD'; // prefix
export const CLGDOpt = 'CLGDOpt'; // prefix
export const CLMDH = 'CLMDH'; // prefix
export const CLMDM = 'CLMDM'; // prefix
export const CLMDPM = 'CLMDPM';
export const CLMDPP = 'CLMDPP';
export const CLSchemaData = 'CLSchemaData';
export const CLXLI = 'CLXLI';
export const MBExploreSchema = 'MBExploreSchema';
export const MBExploreSchema1 = 'MBExploreSchema1';
export const MBGDMD = 'MBGDMD';
export const MBItemSchema = 'MBItemSchema';
export const MBMDFILTER = 'MBMDFILTER'; // prefix
export const MBMDPL = 'MBMDPL';
export const MBMDPM3213026 = 'MBMDPM3213026';
export const MBNonItemSchema = 'MBNonItemSchema';
export const MBNonItemschema2 = 'MBNonItemschema2';

// Print / lots (CLP*, CLS*, MBPDF*, CLL*)
export const CLLEL = 'CLLEL';
export const CLLIMP = 'CLLIMP';
export const CLLRQ = 'CLLRQ';
export const CLLSEC = 'CLLSEC';
export const CLLabelCharsTest = 'CLLabelCharsTest'; // prefix
export const CLLabelType = 'CLLabelType';
export const CLPBR374765 = 'CLPBR374765';
export const CLPECancelled = 'CLPECancelled';
export const CLPEMgmt = 'CLPEMgmt';
export const CLPRL = 'CLPRL';
export const CLPSR = 'CLPSR'; // prefix
export const CLPTP560850 = 'CLPTP560850';
export const CLPTP560850L = 'CLPTP560850L';
export const CLSCL = 'CLSCL';
export const CLSEL = 'CLSEL';
export const CLSIL = 'CLSIL';
export const CLSPL = 'CLSPL';
export const CLSPL395711 = 'CLSPL395711';
export const CLSPL395711O = 'CLSPL395711O';
export const CLSSL = 'CLSSL';
export const CLSaveAsNewCopy = 'CLSaveAsNewCopy'; // prefix
export const CLSaveAsNewSrc = 'CLSaveAsNewSrc'; // prefix
export const CLSide = 'CLSide'; // prefix
export const CLSideItm = 'CLSideItm'; // prefix
export const CLSmkItm = 'CLSmkItm';
export const CLSmkLang = 'CLSmkLang';
export const MBPDF = 'MBPDF';
export const MBPDF2 = 'MBPDF2'; // prefix
export const MBPDF6 = 'MBPDF6'; // prefix
export const MBPDFT = 'MBPDFT'; // prefix

// Images / Info (CLIMG*, CLINF*)
export const CLIMG044824 = 'CLIMG044824';
export const CLIMGA827831 = 'CLIMGA827831';
export const CLIMGU = 'CLIMGU'; // prefix
export const CLINF = 'CLINF'; // prefix
export const CLINF387735 = 'CLINF387735';
export const CLINFIMP01 = 'CLINFIMP01';

// Documents / links (MBD*)
export const MBDLNOPE1 = 'MBDLNOPE1';
export const MBDLORDER1 = 'MBDLORDER1';
export const MBDOCX = 'MBDOCX';

// Other
export const CL6630 = 'CL6630'; // prefix
export const CLApproveTest = 'CLApproveTest'; // prefix
export const CLCombo = 'CLCombo'; // prefix
export const CLComboItm = 'CLComboItm'; // prefix
export const CLCommentsTest = 'CLCommentsTest'; // prefix
export const CLDashA = 'CLDashA'; // prefix
export const CLDashB = 'CLDashB'; // prefix
export const CLDashI = 'CLDashI'; // prefix
export const CLDownloadTest = 'CLDownloadTest'; // prefix
export const CLEXP = 'CLEXP'; // prefix
export const CLEditAttrsTest = 'CLEditAttrsTest'; // prefix
export const CLFlaUITest = 'CLFlaUITest'; // prefix
export const CLGetDataTest = 'CLGetDataTest'; // prefix
export const CLNotifA = 'CLNotifA'; // prefix
export const CLNotifB = 'CLNotifB'; // prefix
export const CLOTHERITEM = 'CLOTHERITEM';
export const CLReplaceTest = 'CLReplaceTest'; // prefix
export const CLRetireTest = 'CLRetireTest'; // prefix
export const CLVerItm = 'CLVerItm'; // prefix
export const CLVerTpl = 'CLVerTpl'; // prefix
export const CLViewEditTest = 'CLViewEditTest'; // prefix
export const CLWorkflowTest = 'CLWorkflowTest'; // prefix
export const CLZZL = 'CLZZL'; // prefix
export const CLZZO = 'CLZZO'; // prefix
export const MBAUT = 'MBAUT';
export const MBCodesTest = 'MBCodesTest';
export const MBCustom = 'MBCustom';
export const MBINDD = 'MBINDD';
export const MBLCCR3269267 = 'MBLCCR3269267';
export const MBLangS = 'MBLangS';
export const MBPWSS1 = 'MBPWSS1';
export const MBSide = 'MBSide';
export const MBSome2 = 'MBSome2';
export const MBSomeSecurity = 'MBSomeSecurity';
export const MBTestGroup1 = 'MBTestGroup1';
export const MBUser11 = 'MBUser11';
export const MBUser12 = 'MBUser12';

// Prefixes of names built in template strings (`${PREFIX}${stamp}`)
export const CLAPI = 'CLAPI'; // prefix
export const CLAPINoSuchServer = 'CLAPINoSuchServer'; // prefix
export const CLAPIPE = 'CLAPIPE'; // prefix
export const CLAPIRate = 'CLAPIRate'; // prefix
export const CLAPIUnk = 'CLAPIUnk'; // prefix
export const CLAttach = 'CLAttach'; // prefix
export const CLBQL = 'CLBQL'; // prefix
export const CLBQM = 'CLBQM'; // prefix
export const CLBQN = 'CLBQN'; // prefix
export const CLBQO = 'CLBQO'; // prefix
export const CLBQR = 'CLBQR'; // prefix
export const CLBQZL = 'CLBQZL'; // prefix
export const CLBQZO = 'CLBQZO'; // prefix
export const CLCT = 'CLCT'; // prefix
export const CLCX = 'CLCX'; // prefix
export const CLDL = 'CLDL'; // prefix
export const CLDM = 'CLDM'; // prefix
export const CLDMB = 'CLDMB'; // prefix
export const CLDMI = 'CLDMI'; // prefix
export const CLDMQ = 'CLDMQ'; // prefix
export const CLDMS = 'CLDMS'; // prefix
export const CLDMX = 'CLDMX'; // prefix
export const CLExpItm = 'CLExpItm'; // prefix
export const CLExpPre = 'CLExpPre'; // prefix
export const CLExpTmp = 'CLExpTmp'; // prefix
export const CLFLX = 'CLFLX'; // prefix
export const CLGSD = 'CLGSD'; // prefix
export const CLIMG = 'CLIMG'; // prefix
export const CLLICO = 'CLLICO'; // prefix
export const CLLIMPA = 'CLLIMPA'; // prefix
export const CLLIMPB = 'CLLIMPB'; // prefix
export const CLLMA = 'CLLMA'; // prefix
export const CLLML = 'CLLML'; // prefix
export const CLLMO = 'CLLMO'; // prefix
export const CLLPE = 'CLLPE'; // prefix
export const CLLPI = 'CLLPI'; // prefix
export const CLLPO = 'CLLPO'; // prefix
export const CLLPR = 'CLLPR'; // prefix
export const CLLSEC1 = 'CLLSEC1'; // prefix
export const CLLSEC2 = 'CLLSEC2'; // prefix
export const CLLSEC3 = 'CLLSEC3'; // prefix
export const CLLSEC4 = 'CLLSEC4'; // prefix
export const CLLang = 'CLLang'; // prefix
export const CLLangB = 'CLLangB'; // prefix
export const CLLangI = 'CLLangI'; // prefix
export const CLLangQ = 'CLLangQ'; // prefix
export const CLLangX = 'CLLangX'; // prefix
export const CLLinkAct = 'CLLinkAct'; // prefix
export const CLLinkEdit = 'CLLinkEdit'; // prefix
export const CLMD = 'CLMD'; // prefix
export const CLMDA = 'CLMDA'; // prefix
export const CLMDE = 'CLMDE'; // prefix
export const CLMDF = 'CLMDF'; // prefix
export const CLMDJ = 'CLMDJ'; // prefix
export const CLMDL = 'CLMDL'; // prefix
export const CLMDML = 'CLMDML'; // prefix
export const CLMDMO = 'CLMDMO'; // prefix
export const CLMDPE = 'CLMDPE'; // prefix
export const CLMDPEO = 'CLMDPEO'; // prefix
export const CLMDPL = 'CLMDPL'; // prefix
export const CLMDPO = 'CLMDPO'; // prefix
export const CLMDPQL = 'CLMDPQL'; // prefix
export const CLMDPQO = 'CLMDPQO'; // prefix
export const CLMDPV = 'CLMDPV'; // prefix
export const CLMDQ = 'CLMDQ'; // prefix
export const CLMDR = 'CLMDR'; // prefix
export const CLMDT = 'CLMDT'; // prefix
export const CLMDU = 'CLMDU'; // prefix
export const CLMDV = 'CLMDV'; // prefix
export const CLMDVO = 'CLMDVO'; // prefix
export const CLMDX = 'CLMDX'; // prefix
export const CLNoCreate = 'CLNoCreate'; // prefix
export const CLPBL = 'CLPBL'; // prefix
export const CLPBO = 'CLPBO'; // prefix
export const CLPBR = 'CLPBR'; // prefix
export const CLPBRO = 'CLPBRO'; // prefix
export const CLPCL = 'CLPCL'; // prefix
export const CLPCO = 'CLPCO'; // prefix
export const CLPOE = 'CLPOE'; // prefix
export const CLPRO = 'CLPRO'; // prefix
export const CLPTP = 'CLPTP'; // prefix
export const CLPW6614 = 'CLPW6614'; // prefix
export const CLPWFlow = 'CLPWFlow'; // prefix
export const CLPWG = 'CLPWG'; // prefix
export const CLPWN = 'CLPWN'; // prefix
export const CLPWPreset = 'CLPWPreset'; // prefix
export const CLPWU = 'CLPWU'; // prefix
export const CLRL = 'CLRL'; // prefix
export const CLSEC = 'CLSEC'; // prefix
export const CLSMR = 'CLSMR'; // prefix
export const CLSmkAtt = 'CLSmkAtt'; // prefix
export const CLSmkDict = 'CLSmkDict'; // prefix
export const CLSmkMdm = 'CLSmkMdm'; // prefix
export const CLSmkPreset = 'CLSmkPreset'; // prefix
export const CLSmkTpl = 'CLSmkTpl'; // prefix
export const CLSmkXl = 'CLSmkXl'; // prefix
export const CLTab = 'CLTab'; // prefix
export const CLTabA = 'CLTabA'; // prefix
export const CLTabB = 'CLTabB'; // prefix
export const CLTabR = 'CLTabR'; // prefix
export const CLUAT6600 = 'CLUAT6600'; // prefix
export const CLUATN = 'CLUATN'; // prefix
export const CLUATNO = 'CLUATNO'; // prefix
export const CLUATP = 'CLUATP'; // prefix
export const CLUATPO = 'CLUATPO'; // prefix
export const CLWFTpl = 'CLWFTpl'; // prefix
export const CLWS = 'CLWS'; // prefix
export const MB6512A = 'MB6512A'; // prefix
export const MB6512B = 'MB6512B'; // prefix
export const MB6512C = 'MB6512C'; // prefix
export const MB6512D = 'MB6512D'; // prefix
