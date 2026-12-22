/**
 * 대시보드 — Open API 전체 시트 스냅샷. Web App
 * dbSyncOpenAll() = members → products(1p) → orders (시작 시 `imwebEnsureAccessTokenForOpenSync_`로 refresh)
 *
 * POST: 본문 `text/plain` 또는 `application/x-www-form-urlencoded` — `action=ping|syncOpenFull`
 * GET+JSONP(브라우저): `?format=jsonp&callback=NAME&action=...` — TextOutput엔 CORS(setHeader) API가 **없어**
 *   fetch는 크로스 오리진 읽기에 CORS가 필요 → JSONP는 `<script src>`로 우회(임웹/솔루션편입 대시보드)
 */

function openSyncTextOutputJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * JSONP: `NAME({...json...});` — setHeader 불필요
 * @param {Object} obj
 * @param {string} callbackName
 */
function openSyncTextOutputJsonp_(obj, callbackName) {
  var safe = String(callbackName != null ? callbackName : '')
    .replace(/[^0-9a-zA-Z_$]/g, '')
    .replace(/^([0-9])/, '_$1');
  if (safe.length < 1) {
    safe = '_solpathCb';
  }
  if (safe.length > 64) {
    safe = safe.slice(0, 64);
  }
  var json = JSON.stringify(obj);
  if (json == null) {
    json = '{}';
  }
  /** script src로 삽입될 때 문자열 안의 `</script>` 등이 HTML 파서에 먹혀 조기 종료 → JSONP 실패. */
  json = openSyncJsonpSanitizeJsonForScript_(json);
  var t = safe + '(' + json + ');';
  return ContentService.createTextOutput(t).setMimeType(ContentService.MimeType.JAVASCRIPT);
}

/**
 * JSONP 본문을 &lt;script&gt; 안에 넣을 때 안전하게 (XSS·조기 &lt;/script&gt; 종료 방지)
 * @param {string} jsonStr
 * @return {string}
 */
function openSyncJsonpSanitizeJsonForScript_(jsonStr) {
  return String(jsonStr).replace(/</g, '\\u003c');
}

/**
 * doGet: `?format=jsonp&callback=...&action=...` — Code.js 맨 앞에서만 호출
 * @param {Object} e
 * @param {string} callbackName
 * @return {GoogleAppsScript.Content.TextOutput}
 */
function openSyncJsonpFromGet_(e, callbackName) {
  var action = '';
  try {
    action = openSyncGetActionFromRequest_(e) || '';
  } catch (err) {
    return openSyncTextOutputJsonp_(
      {
        ok: false,
        error: {
          code: 'BAD_REQUEST',
          message: err && err.message != null ? String(err.message) : String(err)
        }
      },
      callbackName
    );
  }
  if (action.length < 1) {
    Logger.log('openSyncJsonpFromGet_: action empty');
    return openSyncTextOutputJsonp_(
      { ok: false, error: { code: 'BAD_REQUEST', message: 'action required' } },
      callbackName
    );
  }
  try {
    return openSyncTextOutputJsonp_(openSyncRouteAction_(action, e), callbackName);
  } catch (x) {
    /** 예외가 그대로 나가면 200+HTML이 오고, JSONP <script>가 콜백을 못 부름 → 프론트 "초기화 실패"만 뜸 */
    return openSyncTextOutputJsonp_(
      {
        ok: false,
        error: { code: 'INTERNAL', message: x && x.message != null ? String(x.message) : String(x) }
      },
      callbackName
    );
  }
}

/**
 * @return {string[]}
 */
function openSyncAllowedActions_() {
  return [
    'ping',
    'syncOpenFull',
    'syncMasterNow',
    'productMappingState',
    'productMappingList',
    'initOperationsSheets',
    'operationsMappingUpsertMissing',
    'productMappingApply',
    'productMappingReset',
    'initAnalyticsSheets',
    'analyticsRebuild02',
    'analyticsTargetsGet',
    'analyticsTargetsApply',
    'analyticsTableExport',
    'analyticsResetAll',
    'analyticsMasterActualsGet',
    'analyticsFactRebuild',
    'analyticsFactRowsGet',
    'analyticsFactReport',
    'initStudentMgmtSheets',
    'studentMgmtRebuildFromMaster',
    'studentMgmtDateEditorList',
    'studentMgmtDateEditorSave',
    'studentMgmtDateEditorSaveBatch',
    'studentMgmtMemberList',
    'studentMgmtMemberSave',
    'studentMgmtDailyPeopleReport',
    'studentMgmtDailyPeopleProductMembers',
    'studentMgmtRenewalStatusReport',
    'studentMgmtRenewalStatusProductMembers',
    'studentMgmtExportReportsBundle',
    'analyticsExportStagingPut',
    'analyticsTableExportFromStaging',
    'plannerMatch',
    'plannerBootstrap',
    'plannerCurriculum',
    'plannerAdminVerify',
    'plannerRegistryProfileSave',
    'plannerRegistryManualCreate',
    'plannerPersonalTodosApply',
    'plannerCommonEventSave',
    'plannerCommonEventDelete',
    'initPlannerMasterSheets',
    'plannerRegistryRebuild',
    'plannerDevFullReset'
  ];
}

/**
 * @param {string} action
 * @param {Object|null|undefined} e
 * @return {Object}
 */
function openSyncRouteAction_(action, e) {
  e = e || { parameter: {} };
  if (action === 'ping') {
    return { ok: true, data: { name: 'openSync', version: 15, actions: openSyncAllowedActions_() } };
  }
  /** 플래너(임웹): 관리자와 동일하게 JSONP `GET ?format=jsonp&callback=…&action=…` — `fetch` POST는 GAS TextOutput CORS로 막힐 수 있음. POST(doPost)도 유지. */
  if (action === 'plannerAdminVerify') {
    return dbPlannerAdminVerify_(e);
  }
  if (action === 'plannerMatch') {
    return dbPlannerMatch_(openSyncPlannerBodyFromGetParams_(e));
  }
  if (action === 'plannerBootstrap') {
    return dbPlannerBootstrap_(openSyncPlannerBodyFromGetParams_(e));
  }
  if (action === 'plannerCurriculum') {
    return dbPlannerCurriculum_(openSyncPlannerBodyFromGetParams_(e));
  }
  if (action === 'plannerRegistryProfileSave') {
    return dbPlannerRegistryProfileSave_(openSyncPlannerBodyFromGetParams_(e));
  }
  if (action === 'plannerRegistryManualCreate') {
    return dbPlannerRegistryManualCreate_(openSyncPlannerBodyFromGetParams_(e));
  }
  if (action === 'plannerPersonalTodosApply') {
    return dbPlannerPersonalTodosApply_(openSyncPlannerPersonalTodosBodyFromGet_(e));
  }
  if (action === 'plannerCommonEventSave') {
    return dbPlannerCommonEventSave_(openSyncPlannerCommonEventBodyFromGet_(e));
  }
  if (action === 'plannerCommonEventDelete') {
    return dbPlannerCommonEventDelete_(openSyncPlannerCommonEventBodyFromGet_(e));
  }
  if (action === 'plannerRegistryRebuild') {
    return dbPlannerRebuildRegistryFromMaster_();
  }
  if (action === 'plannerDevFullReset') {
    return dbPlannerDevFullReset_();
  }
  if (action === 'initPlannerMasterSheets') {
    Logger.log('openSyncRouteAction_: initPlannerMasterSheets');
    var rPlInit = dbInitPlannerMasterSheets_();
    if (rPlInit && rPlInit.error) {
      Logger.log('initPlannerMasterSheets error ' + (rPlInit.error.code || '') + ' ' + (rPlInit.error.message || ''));
      return { ok: false, error: { code: rPlInit.error.code, message: rPlInit.error.message } };
    }
    Logger.log('initPlannerMasterSheets ok id=' + (rPlInit && rPlInit.id ? String(rPlInit.id).slice(0, 12) : '') + '…');
    return {
      ok: true,
      data: {
        plannerSpreadsheetId: rPlInit.id,
        plannerSpreadsheetUrl: rPlInit.url,
        alreadyConfigured: rPlInit.already,
        createdNew: rPlInit.createdNew
      }
    };
  }
  if (action === 'syncOpenFull') {
    try {
      var data0 = dbSyncOpenAll();
      data0.spreadsheetUrl = openSyncMasterSpreadsheetUrl_();
      return { ok: true, data: data0 };
    } catch (x) {
      return {
        ok: false,
        error: 'SYNC_FAILED',
        message: x && x.message != null ? String(x.message) : String(x)
      };
    }
  }
  if (action === 'syncMasterNow') {
    try {
      var dataM = dbSyncOpenAll();
      return {
        ok: true,
        data: {
          membersRows: dataM && dataM.members && dataM.members.rows != null ? dataM.members.rows : null,
          productsRows: dataM && dataM.products && dataM.products.rows != null ? dataM.products.rows : null,
          ordersRows: dataM && dataM.orders && dataM.orders.orderRows != null ? dataM.orders.orderRows : null,
          itemsRows: dataM && dataM.orders && dataM.orders.itemRows != null ? dataM.orders.itemRows : null
        }
      };
    } catch (xM) {
      return {
        ok: false,
        error: { code: 'SYNC_FAILED', message: xM && xM.message != null ? String(xM.message) : String(xM) }
      };
    }
  }
  if (action === 'productMappingState') {
    return dbProductMappingState_();
  }
  if (action === 'productMappingList') {
    return dbProductMappingList_();
  }
  if (action === 'initOperationsSheets') {
    var r0 = dbInitOperationsSheets_();
    if (r0 && r0.error) {
      return { ok: false, error: { code: r0.error.code, message: r0.error.message } };
    }
    return {
      ok: true,
      data: {
        operationsSpreadsheetId: r0.id,
        operationsSpreadsheetUrl: r0.url,
        alreadyConfigured: r0.already,
        productMappingHeadersApplied: r0.productMappingHeadersApplied,
        createdNew: r0.createdNew,
        seededRowCount: r0.seededRowCount != null ? r0.seededRowCount : 0
      }
    };
  }
  if (action === 'operationsMappingUpsertMissing') {
    return dbPmUpsertMissingProductsIntoMapping_();
  }
  if (action === 'productMappingApply') {
    var rows0 = openSyncExtractRowsForApply_(e);
    if (!rows0 || !rows0.length) {
      return { ok: false, error: { code: 'BAD_REQUEST', message: 'payload 또는 rows 없음' } };
    }
    return dbProductMappingApply_(rows0);
  }
  if (action === 'productMappingReset') {
    return dbProductMappingResetFromMaster_();
  }
  if (action === 'initAnalyticsSheets') {
    var rAn = dbInitAnalyticsSheets_();
    if (rAn && rAn.error) {
      return { ok: false, error: { code: rAn.error.code, message: rAn.error.message } };
    }
    return {
      ok: true,
      data: {
        analyticsSpreadsheetId: rAn.id,
        analyticsSpreadsheetUrl: rAn.url,
        alreadyConfigured: rAn.already,
        createdNew: rAn.createdNew
      }
    };
  }
  if (action === 'analyticsRebuild02') {
    return dbAnalyticsRebuild02FromMaster_();
  }
  if (action === 'analyticsTargetsGet') {
    return dbAnalyticsTargetsRead_();
  }
  if (action === 'analyticsTargetsApply') {
    var tr = openSyncExtractTargetRowsForApply_(e);
    if (tr === null) {
      return { ok: false, error: { code: 'BAD_REQUEST', message: 'payload 또는 rows 없음' } };
    }
    return dbAnalyticsTargetsApply_(tr);
  }
  if (action === 'analyticsTableExport') {
    var pEx = openSyncExtractPayloadJson_(e);
    if (!pEx) {
      return { ok: false, error: { code: 'BAD_REQUEST', message: 'payload 없음' } };
    }
    return dbAnalyticsExportTableToSheet_(pEx);
  }
  if (action === 'analyticsExportStagingPut') {
    var pSt = e.parameter || {};
    /** GAS 웹앱 예약 쿼리 키 `sid` 사용 금지(405) — https://developers.google.com/apps-script/guides/web */
    var sid0 = pSt.exSid != null ? String(pSt.exSid).trim() : '';
    var seq0 = parseInt(String(pSt.seq != null ? pSt.seq : ''), 10);
    var tot0 = parseInt(String(pSt.total != null ? pSt.total : ''), 10);
    var bod0 = pSt.body != null ? String(pSt.body) : '';
    return dbAnalyticsExportStagingPut_(sid0, seq0, tot0, bod0);
  }
  if (action === 'analyticsTableExportFromStaging') {
    var pSc = e.parameter || {};
    var sid1 = pSc.exSid != null ? String(pSc.exSid).trim() : '';
    return dbAnalyticsExportStagingCommit_(sid1);
  }
  if (action === 'analyticsResetAll') {
    return dbAnalyticsResetAll_();
  }
  if (action === 'analyticsMasterActualsGet') {
    var pAc = e.parameter || {};
    var yAc = parseInt(String(pAc.year != null ? pAc.year : ''), 10);
    var mRawAc = pAc.month != null ? String(pAc.month).trim() : '';
    var mAc = mRawAc === '' ? NaN : parseInt(mRawAc, 10);
    var nowAc = new Date();
    if (!isFinite(yAc) || yAc < 2000 || yAc > 2100) {
      yAc = nowAc.getFullYear();
    }
    if (!isFinite(mAc) || mAc < 0 || mAc > 12) {
      mAc = nowAc.getMonth() + 1;
    }
    var scopeAc = pAc.scope != null ? String(pAc.scope).trim().toLowerCase() : '';
    return dbAnalyticsMasterActualsGet_(yAc, mAc, scopeAc);
  }
  if (action === 'analyticsFactRebuild') {
    var pFr = e.parameter || {};
    var yFr = parseInt(String(pFr.year != null ? pFr.year : ''), 10);
    var mFr = parseInt(String(pFr.month != null ? pFr.month : ''), 10);
    if (!isFinite(yFr) || yFr < 2000 || yFr > 2100) {
      return { ok: false, error: { code: 'BAD_REQUEST', message: 'year(2000–2100)이 필요합니다.' } };
    }
    if (!isFinite(mFr) || mFr < 0 || mFr > 12) {
      return { ok: false, error: { code: 'BAD_REQUEST', message: 'month(0–12) — 0이면 그 해 1~12월 전부' } };
    }
    return dbAnalyticsFactRebuildFromMaster_(yFr, mFr);
  }
  if (action === 'analyticsFactRowsGet') {
    var pRows = e.parameter || {};
    var yR = parseInt(String(pRows.year != null ? pRows.year : ''), 10);
    var mR = parseInt(String(pRows.month != null ? pRows.month : ''), 10);
    var nowR = new Date();
    if (!isFinite(yR) || yR < 2000 || yR > 2100) {
      yR = nowR.getFullYear();
    }
    if (!isFinite(mR) || mR < 0 || mR > 12) {
      mR = nowR.getMonth() + 1;
    }
    return dbAnalyticsFactRowsGet_(yR, mR);
  }
  if (action === 'analyticsFactReport') {
    var pRep = e.parameter || {};
    var yRp = parseInt(String(pRep.year != null ? pRep.year : ''), 10);
    var mRp = parseInt(String(pRep.month != null ? pRep.month : ''), 10);
    var nowP = new Date();
    if (!isFinite(yRp) || yRp < 2000 || yRp > 2100) {
      yRp = nowP.getFullYear();
    }
    /** 0 = 해당 연도 1~12월 일별(집계 02·dbAnalyticsFactReportComputed_와 동일) */
    if (!isFinite(mRp) || mRp < 0 || mRp > 12) {
      mRp = nowP.getMonth() + 1;
    }
    return { ok: true, data: dbAnalyticsFactReportComputed_(yRp, mRp) };
  }
  if (action === 'initStudentMgmtSheets') {
    var rStu = dbInitStudentMgmtSheets_();
    if (rStu && rStu.error) {
      return { ok: false, error: { code: rStu.error.code, message: rStu.error.message } };
    }
    return {
      ok: true,
      data: {
        studentSpreadsheetId: rStu.id,
        studentSpreadsheetUrl: rStu.url,
        alreadyConfigured: rStu.already,
        createdNew: rStu.createdNew
      }
    };
  }
  if (action === 'studentMgmtRebuildFromMaster') {
    return dbStudentMgmtRebuildFromMaster_();
  }
  if (action === 'studentMgmtDateEditorList') {
    return dbStudentMgmtDateEditorList_();
  }
  if (action === 'studentMgmtDateEditorSave') {
    var pStuSave = openSyncExtractPayloadJson_(e);
    if (!pStuSave) {
      return { ok: false, error: { code: 'BAD_REQUEST', message: 'payload 없음' } };
    }
    return dbStudentMgmtDateEditorSave_(pStuSave);
  }
  if (action === 'studentMgmtDateEditorSaveBatch') {
    var pStuSaveB = openSyncExtractPayloadJson_(e);
    if (!pStuSaveB) {
      return { ok: false, error: { code: 'BAD_REQUEST', message: 'payload 없음' } };
    }
    return dbStudentMgmtDateEditorSaveBatch_(pStuSaveB);
  }
  if (action === 'studentMgmtMemberList') {
    return dbStudentMgmtMemberList_();
  }
  if (action === 'studentMgmtMemberSave') {
    var pStuMemSave = openSyncExtractPayloadJson_(e);
    if (!pStuMemSave) {
      return { ok: false, error: { code: 'BAD_REQUEST', message: 'payload 없음' } };
    }
    return dbStudentMgmtMemberSave_(pStuMemSave);
  }
  if (action === 'studentMgmtDailyPeopleReport') {
    var pStuDaily = openSyncExtractPayloadJson_(e);
    if (!pStuDaily) {
      return { ok: false, error: { code: 'BAD_REQUEST', message: 'payload 없음' } };
    }
    return dbStudentMgmtDailyPeopleReport_(pStuDaily);
  }
  if (action === 'studentMgmtDailyPeopleProductMembers') {
    var pStuDailyM = openSyncExtractPayloadJson_(e);
    if (!pStuDailyM) {
      return { ok: false, error: { code: 'BAD_REQUEST', message: 'payload 없음' } };
    }
    return dbStudentMgmtDailyPeopleProductMembers_(pStuDailyM);
  }
  if (action === 'studentMgmtRenewalStatusReport') {
    var pStuRen = openSyncExtractPayloadJson_(e) || {};
    return dbStudentMgmtRenewalStatusReport_(pStuRen);
  }
  if (action === 'studentMgmtRenewalStatusProductMembers') {
    var pStuRenM = openSyncExtractPayloadJson_(e);
    if (!pStuRenM) {
      return { ok: false, error: { code: 'BAD_REQUEST', message: 'payload 없음' } };
    }
    return dbStudentMgmtRenewalStatusProductMembers_(pStuRenM);
  }
  if (action === 'studentMgmtExportReportsBundle') {
    var pStuBundle = openSyncExtractPayloadJson_(e);
    if (!pStuBundle) {
      return { ok: false, error: { code: 'BAD_REQUEST', message: 'payload 없음' } };
    }
    return dbStudentMgmtExportReportsBundle_(pStuBundle);
  }
  Logger.log('openSyncRouteAction_: UNKNOWN_ACTION action=' + String(action));
  return {
    ok: false,
    error: {
      code: 'UNKNOWN_ACTION',
      message:
        '이 Web App 배포에 action "' +
        String(action) +
        '" 가 없습니다. clasp push 후 **새 버전 배포**를 했는지 확인하세요.'
    },
    allowed: openSyncAllowedActions_()
  };
}

/**
 * @param {string} action
 * @return {Object}
 */
function openSyncExecuteAction_(action) {
  return openSyncRouteAction_(action, null);
}

/**
 * @param {Object} e
 * @return {any[]|null}
 */
function openSyncExtractRowsForApply_(e) {
  e = e || {};
  var p = e.parameter || {};
  var bodyText = p.payload != null ? String(p.payload) : '';
  if (!bodyText.length && e.postData && e.postData.contents) {
    var lo0 = (e.postData.type != null ? String(e.postData.type) : '').toLowerCase();
    if (lo0.indexOf('application/x-www-form-urlencoded') >= 0 || lo0.indexOf('text/plain') >= 0 || !lo0.length) {
      var f0 = openSyncParseFormUrlEncoded_(String(e.postData.contents));
      if (f0 && f0.payload != null) {
        bodyText = String(f0.payload);
      }
    }
  }
  if (bodyText.length) {
    var j;
    try {
      j = JSON.parse(bodyText);
    } catch (e1) {
      try {
        j = JSON.parse(decodeURIComponent(bodyText));
      } catch (e2) {
        j = null;
      }
    }
    if (j && j.rows && j.rows.length) {
      return j.rows;
    }
  }
  if (e.postData && e.postData.contents) {
    var raw = String(e.postData.contents);
    var lo = (e.postData.type != null ? String(e.postData.type) : '').toLowerCase();
    if (lo.indexOf('application/json') >= 0) {
      try {
        var jo = JSON.parse(raw);
        if (jo && jo.rows && jo.rows.length) {
          return jo.rows;
        }
      } catch (ej) {}
    }
  }
  return null;
}

/**
 * `analyticsTargetsApply` — `rows: []` 로 전체 비우기 허용
 * @param {Object} e
 * @return {any[]|null}
 */
function openSyncExtractTargetRowsForApply_(e) {
  e = e || {};
  var p = e.parameter || {};
  var bodyText = p.payload != null ? String(p.payload) : '';
  if (!bodyText.length && e.postData && e.postData.contents) {
    var lo0 = (e.postData.type != null ? String(e.postData.type) : '').toLowerCase();
    if (lo0.indexOf('application/x-www-form-urlencoded') >= 0 || lo0.indexOf('text/plain') >= 0 || !lo0.length) {
      var f0 = openSyncParseFormUrlEncoded_(String(e.postData.contents));
      if (f0 && f0.payload != null) {
        bodyText = String(f0.payload);
      }
    }
  }
  if (bodyText.length) {
    var j;
    try {
      j = JSON.parse(bodyText);
    } catch (e1) {
      try {
        j = JSON.parse(decodeURIComponent(bodyText));
      } catch (e2) {
        j = null;
      }
    }
    if (j && Array.isArray(j.rows)) {
      return j.rows;
    }
  }
  if (e.postData && e.postData.contents) {
    var raw = String(e.postData.contents);
    var lo = (e.postData.type != null ? String(e.postData.type) : '').toLowerCase();
    if (lo.indexOf('application/json') >= 0) {
      try {
        var jo = JSON.parse(raw);
        if (jo && Array.isArray(jo.rows)) {
          return jo.rows;
        }
      } catch (ej) {}
    }
  }
  return null;
}

/**
 * payload(JSON 문자열)를 객체로 읽는다.
 * @param {Object} e
 * @return {Object|null}
 */
function openSyncExtractPayloadJson_(e) {
  e = e || {};
  var p = e.parameter || {};
  var bodyText = p.payload != null ? String(p.payload) : '';
  if (!bodyText.length && e.postData && e.postData.contents) {
    var lo0 = (e.postData.type != null ? String(e.postData.type) : '').toLowerCase();
    if (lo0.indexOf('application/x-www-form-urlencoded') >= 0 || lo0.indexOf('text/plain') >= 0 || !lo0.length) {
      var f0 = openSyncParseFormUrlEncoded_(String(e.postData.contents));
      if (f0 && f0.payload != null) {
        bodyText = String(f0.payload);
      }
    }
  }
  if (bodyText.length) {
    try {
      return JSON.parse(bodyText);
    } catch (e1) {
      try {
        return JSON.parse(decodeURIComponent(bodyText));
      } catch (e2) {
        return null;
      }
    }
  }
  if (e.postData && e.postData.contents) {
    var raw = String(e.postData.contents);
    var lo = (e.postData.type != null ? String(e.postData.type) : '').toLowerCase();
    if (lo.indexOf('application/json') >= 0) {
      try {
        return JSON.parse(raw);
      } catch (ej) {}
    }
  }
  return null;
}

/**
 * @param {Object} e
 * @return {string}
 */
function openSyncGetActionFromRequest_(e) {
  e = e || {};
  var p = e.parameter || {};
  var action = p.action != null ? String(p.action).trim() : '';
  if (action.length) {
    return action;
  }
  var post = e.postData;
  if (!post || post.contents == null) {
    return '';
  }
  var ct = post.type != null ? String(post.type).toLowerCase() : '';
  var raw = String(post.contents);
  if (ct.length) {
    if (ct.indexOf('application/x-www-form-urlencoded') < 0 && ct.indexOf('text/plain') < 0) {
      return '';
    }
  }
  var q = openSyncParseFormUrlEncoded_(raw);
  return q.action != null ? String(q.action).trim() : '';
}

/**
 * @param {string} body
 * @return {Object}
 */
function openSyncParseFormUrlEncoded_(body) {
  var o = {};
  if (!body || !String(body).length) {
    return o;
  }
  var parts = String(body).split('&');
  var a;
  for (a = 0; a < parts.length; a++) {
    var part = parts[a];
    var i = part.indexOf('=');
    if (i < 0) {
      continue;
    }
    var k2 = decodeURIComponent(part.slice(0, i).replace(/\+/g, ' '));
    var v2 = decodeURIComponent(part.slice(i + 1).replace(/\+/g, ' '));
    o[k2] = v2;
  }
  return o;
}

/**
 * JSONP GET 전용 — `e.parameter` 에서 플래너 본문 조립 (`doPost` JSON과 동일 필드).
 * - `p0` `p1` `p2`: 휴대전화 세 칸(숫자만 권장, 서버에서 비숫자 제거)
 * - `n`: 이름(선택)
 * - `m`: `plannerBootstrap` 시 `link_key` (레거시 쿼리명 유지)
 * - `year_month` 또는 `ym`: 선택, `yyyy-MM` → 학생 월 탭 스텁 read
 * - `student_profile`: JSON 문자열 (`plannerRegistryProfileSave`) — URL 길이 제한에 유의
 * - `todos`: JSON 배열 문자열 (`plannerPersonalTodosApply`) — URL 길이 제한에 유의
 *
 * @param {Object} e
 * @return {{ phoneSegments: string[], name: string, linkKey: string, memberCode: string, year_month?: string, student_profile?: Object, todos?: Object[] }}
 */
function openSyncPlannerBodyFromGetParams_(e) {
  e = e || {};
  var p = e.parameter || {};
  var p0 = String(p.p0 != null ? p.p0 : '').replace(/\D/g, '');
  var p1 = String(p.p1 != null ? p.p1 : '').replace(/\D/g, '');
  var p2 = String(p.p2 != null ? p.p2 : '').replace(/\D/g, '');
  var linkKey = String(p.m != null ? p.m : p.linkKey != null ? p.linkKey : '').trim();
  var ymRaw = String(p.ym != null ? p.ym : p.year_month != null ? p.year_month : '').trim();
  var spRaw = String(p.student_profile != null ? p.student_profile : '').trim();
  /** @type {{ phoneSegments: string[], name: string, linkKey: string, memberCode: string, year_month?: string, student_profile?: Object }} */
  var out = {
    phoneSegments: [p0, p1, p2],
    name: String(p.n != null ? p.n : ''),
    linkKey: linkKey,
    memberCode: linkKey
  };
  if (ymRaw.length) {
    var ymNorm = dbPlannerNormalizeYearMonthFromBody_({ year_month: ymRaw });
    if (ymNorm.length) {
      out.year_month = ymNorm;
    }
  }
  if (spRaw.length) {
    try {
      out.student_profile = JSON.parse(spRaw);
    } catch (spErr) {
      Logger.log('openSyncPlannerBodyFromGetParams_: student_profile JSON.parse failed');
    }
  }
  var mpnRaw = String(p.monthly_plan_notices_patch != null ? p.monthly_plan_notices_patch : '').trim();
  if (mpnRaw.length) {
    out.monthly_plan_notices_patch = mpnRaw;
  }
  return out;
}

/**
 * JSONP GET — `plannerPersonalTodosApply` 본문 (`todos` JSON 문자열).
 * @param {Object} e
 * @return {{ phoneSegments: string[], name: string, linkKey: string, memberCode: string, link_key: string, year_month?: string, todos: Object[] }}
 */
function openSyncPlannerPersonalTodosBodyFromGet_(e) {
  var out = openSyncPlannerBodyFromGetParams_(e);
  e = e || {};
  var p = e.parameter || {};
  var todosRaw = String(p.todos != null ? p.todos : '').trim();
  /** @type {Object[]} */
  var todos = [];
  if (todosRaw.length) {
    try {
      var parsed = JSON.parse(todosRaw);
      if (Object.prototype.toString.call(parsed) === '[object Array]') {
        todos = parsed;
      }
    } catch (todosErr) {
      Logger.log('openSyncPlannerPersonalTodosBodyFromGet_: todos JSON.parse failed');
    }
  }
  out.todos = todos;
  out.link_key = out.linkKey;
  return out;
}

/**
 * JSONP GET — 공통 일정 저장·삭제 본문.
 * @param {Object} e
 * @return {{ phoneSegments: string[], name: string, linkKey: string, memberCode: string, link_key: string, title?: string, start_date?: string, end_date?: string, event_id?: string }}
 */
function openSyncPlannerCommonEventBodyFromGet_(e) {
  var out = openSyncPlannerBodyFromGetParams_(e);
  e = e || {};
  var p = e.parameter || {};
  out.link_key = out.linkKey;
  out.title = String(p.title != null ? p.title : '').trim();
  out.start_date = String(p.start_date != null ? p.start_date : p.startDate != null ? p.startDate : '').trim();
  out.end_date = String(p.end_date != null ? p.end_date : p.endDate != null ? p.endDate : '').trim();
  out.event_id = String(p.event_id != null ? p.event_id : p.eventId != null ? p.eventId : '').trim();
  return out;
}

/**
 * @param {Object} e
 */
function doPost(e) {
  e = e || {};
  var jBody = null;
  try {
    if (e.postData && e.postData.contents) {
      var t = (e.postData.type != null ? String(e.postData.type) : '').toLowerCase();
      if (t.indexOf('application/json') >= 0) {
        jBody = JSON.parse(String(e.postData.contents));
      }
    }
  } catch (errJ) {
    jBody = null;
  }
  if (!jBody && e.postData && e.postData.contents) {
    var tPlain = (e.postData.type != null ? String(e.postData.type) : '').toLowerCase();
    if (tPlain.indexOf('text/plain') >= 0) {
      var rawJ = String(e.postData.contents).trim();
      if (rawJ.charAt(0) === '{') {
        try {
          jBody = JSON.parse(rawJ);
        } catch (_errPlain) {
          jBody = null;
        }
      }
    }
  }
  if (jBody && jBody.action === 'plannerAdminVerify') {
    return openSyncTextOutputJson_(dbPlannerAdminVerify_(jBody));
  }
  if (jBody && jBody.action === 'plannerMatch') {
    return openSyncTextOutputJson_(dbPlannerMatch_(jBody));
  }
  if (jBody && jBody.action === 'plannerBootstrap') {
    return openSyncTextOutputJson_(dbPlannerBootstrap_(jBody));
  }
  if (jBody && jBody.action === 'plannerCurriculum') {
    return openSyncTextOutputJson_(dbPlannerCurriculum_(jBody));
  }
  if (jBody && jBody.action === 'plannerRegistryProfileSave') {
    return openSyncTextOutputJson_(dbPlannerRegistryProfileSave_(jBody));
  }
  if (jBody && jBody.action === 'plannerRegistryManualCreate') {
    return openSyncTextOutputJson_(dbPlannerRegistryManualCreate_(jBody));
  }
  if (jBody && jBody.action === 'plannerPersonalTodosApply') {
    return openSyncTextOutputJson_(dbPlannerPersonalTodosApply_(jBody));
  }
  if (jBody && jBody.action === 'plannerCommonEventSave') {
    return openSyncTextOutputJson_(dbPlannerCommonEventSave_(jBody));
  }
  if (jBody && jBody.action === 'plannerCommonEventDelete') {
    return openSyncTextOutputJson_(dbPlannerCommonEventDelete_(jBody));
  }
  if (jBody && jBody.action === 'initPlannerMasterSheets') {
    var rPl0 = dbInitPlannerMasterSheets_();
    if (rPl0 && rPl0.error) {
      return openSyncTextOutputJson_({ ok: false, error: { code: rPl0.error.code, message: rPl0.error.message } });
    }
    return openSyncTextOutputJson_({
      ok: true,
      data: {
        plannerSpreadsheetId: rPl0.id,
        plannerSpreadsheetUrl: rPl0.url,
        alreadyConfigured: rPl0.already,
        createdNew: rPl0.createdNew
      }
    });
  }
  if (jBody && jBody.action === 'plannerRegistryRebuild') {
    return openSyncTextOutputJson_(dbPlannerRebuildRegistryFromMaster_());
  }
  if (jBody && jBody.action === 'plannerDevFullReset') {
    return openSyncTextOutputJson_(dbPlannerDevFullReset_());
  }
  if (jBody && jBody.action === 'productMappingApply' && jBody.rows && jBody.rows.length) {
    return openSyncTextOutputJson_(dbProductMappingApply_(jBody.rows));
  }
  if (jBody && jBody.action === 'initOperationsSheets') {
    var rI = dbInitOperationsSheets_();
    if (rI && rI.error) {
      return openSyncTextOutputJson_({ ok: false, error: { code: rI.error.code, message: rI.error.message } });
    }
    return openSyncTextOutputJson_({
      ok: true,
      data: {
        operationsSpreadsheetId: rI.id,
        operationsSpreadsheetUrl: rI.url,
        alreadyConfigured: rI.already,
        productMappingHeadersApplied: rI.productMappingHeadersApplied,
        createdNew: rI.createdNew,
        seededRowCount: rI.seededRowCount != null ? rI.seededRowCount : 0
      }
    });
  }
  if (jBody && jBody.action === 'initAnalyticsSheets') {
    var rAn0 = dbInitAnalyticsSheets_();
    if (rAn0 && rAn0.error) {
      return openSyncTextOutputJson_({ ok: false, error: { code: rAn0.error.code, message: rAn0.error.message } });
    }
    return openSyncTextOutputJson_({
      ok: true,
      data: {
        analyticsSpreadsheetId: rAn0.id,
        analyticsSpreadsheetUrl: rAn0.url,
        alreadyConfigured: rAn0.already,
        createdNew: rAn0.createdNew
      }
    });
  }
  if (jBody && jBody.action === 'analyticsTargetsApply' && jBody.rows != null && Array.isArray(jBody.rows)) {
    return openSyncTextOutputJson_(dbAnalyticsTargetsApply_(jBody.rows));
  }
  if (jBody && jBody.action === 'analyticsTableExport') {
    return openSyncTextOutputJson_(dbAnalyticsExportTableToSheet_(jBody));
  }
  var action = '';
  try {
    if (jBody && jBody.action) {
      action = String(jBody.action);
    } else {
      action = openSyncGetActionFromRequest_(e) || '';
    }
  } catch (err) {
    return openSyncTextOutputJson_({
      ok: false,
      error: 'BAD_REQUEST',
      message: err && err.message != null ? String(err.message) : String(err)
    });
  }
  if (action === 'productMappingApply' && e.postData) {
    var rA = openSyncExtractRowsForApply_({ postData: e.postData, parameter: {} });
    if (rA && rA.length) {
      return openSyncTextOutputJson_(dbProductMappingApply_(rA));
    }
  }
  return openSyncTextOutputJson_(openSyncRouteAction_(action, e));
}

/**
 * @return {string}
 */
function openSyncMasterSpreadsheetUrl_() {
  var id = PropertiesService.getScriptProperties().getProperty('SHEETS_MASTER_ID');
  id = id != null ? String(id).trim() : '';
  if (!id.length) {
    return '';
  }
  return 'https://docs.google.com/spreadsheets/d/' + id + '/edit';
}

/** OPTIONS — 일부 런타임에선 무시. 본문만. */
function doOptions() {
  return ContentService.createTextOutput('').setMimeType(ContentService.MimeType.TEXT);
}
