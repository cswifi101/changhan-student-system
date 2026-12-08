const SHEET_ID = "1SKIaMuZDO6qPby8zWUw6V39QLd-Z8IBBPBQRAse5rYg";
const WEB_APP_URL = "https://script.google.com/macros/s/AKfycbyLppKW0gQYjQYKWkFe45ZwCYuJ6ogwC9sZ6dQcbi32_foQsb-nsHQLFNXDr3cyf1Hg/exec";
const FOLDER_ID = "1KSFSIQy2bIJ38dc4Z2hFjob8Z7OIsY28";
const ADMIN_USER = "ADMIN";
const ADMIN_PASSWORD = "12345";

/**
 * ============================================================================
 *  Student Home Care — ระบบเยี่ยมบ้านและดูแลช่วยเหลือนักเรียนอัจฉริยะ
 *  "ปักหมุดบ้าน เชื่อมโยงความห่วงใย สู่การดูแลนักเรียน"
 *  Backend : Google Apps Script (V8) | Database : Google Sheets | Files : Google Drive
 * ----------------------------------------------------------------------------
 *  หมายเหตุความปลอดภัย
 *  - Configuration ทั้ง 5 ค่าประกาศเพียงครั้งเดียวด้านบนสุดของไฟล์นี้
 *  - รหัสผ่าน 1234 ใช้ทดลองระบบด้วยข้อมูลสมมติเท่านั้น ต้องเปลี่ยนก่อนใช้งานจริง
 *  - ฟังก์ชันภายในทั้งหมดลงท้ายด้วย "_" เพื่อไม่ให้ Client เรียกผ่าน google.script.run ได้
 *  - ฟังก์ชันที่ Client เรียกได้: doGet, setupSystem และ api* เท่านั้น
 * ============================================================================
 */

/* ============================== ค่าคงที่ระบบ ============================== */
const APP = Object.freeze({
  NAME: 'Student Home Care',
  TZ: 'Asia/Bangkok',
  SESSION_IDLE_SEC: 2 * 60 * 60,          // หมดอายุเมื่อไม่ใช้งาน 2 ชั่วโมง
  SESSION_MAX_MS: 12 * 60 * 60 * 1000,    // อายุสูงสุดของ Session 12 ชั่วโมง
  MAX_LOGIN_FAIL: 5,                      // จำนวนครั้งที่ผิดได้
  LOGIN_LOCK_SEC: 15 * 60,                // ล็อก 15 นาที
  MAX_IMAGE_BYTES: 6 * 1024 * 1024,
  PW_ITER: 300,
  ROLES: ['admin', 'executive', 'teacher'],
  FU_STATUS: ['รอดำเนินการ', 'กำลังดำเนินการ', 'นัดหมายติดตาม', 'ช่วยเหลือเรียบร้อย', 'ติดตามต่อเนื่อง'],
  FU_DONE: 'ช่วยเหลือเรียบร้อย'
});

const SCHEMA = Object.freeze({
  Settings: ['Key', 'Value', 'UpdatedAt', 'UpdatedBy'],
  Users: ['UserId', 'Username', 'PasswordHash', 'Salt', 'DisplayName', 'Email', 'Role', 'TeacherId', 'ClassroomIds', 'Active', 'LastLoginAt', 'CreatedAt', 'UpdatedAt', 'CreatedBy', 'UpdatedBy'],
  Teachers: ['TeacherId', 'Prefix', 'FirstName', 'LastName', 'Position', 'Phone', 'Email', 'Active', 'CreatedAt', 'UpdatedAt', 'CreatedBy', 'UpdatedBy'],
  Classrooms: ['ClassroomId', 'Level', 'Grade', 'Room', 'DisplayName', 'AcademicYear', 'HomeroomTeacherId', 'Active', 'CreatedAt', 'UpdatedAt', 'CreatedBy', 'UpdatedBy'],
  Students: ['StudentId', 'StudentCode', 'Number', 'Prefix', 'FirstName', 'LastName', 'PhotoId', 'ClassroomId', 'AcademicYear', 'TeacherId',
    'GuardianName', 'GuardianRelation', 'GuardianOccupation', 'Phone', 'Address',
    'Latitude', 'Longitude', 'GpsAccuracy', 'LocationSource', 'LocationUpdatedAt', 'LocationUpdatedBy',
    'VisitStatus', 'LastVisitDate', 'Note', 'Status', 'CreatedAt', 'UpdatedAt', 'CreatedBy', 'UpdatedBy'],
  HomeVisits: ['VisitId', 'StudentId', 'AcademicYear', 'Semester', 'VisitDate', 'VisitTime', 'TeacherId', 'VisitorName', 'InformantName', 'InformantRelation',
    'FamilyData', 'HousingData', 'BehaviorData', 'HealthNote', 'NeedsNote', 'Observation', 'Strengths', 'Problems', 'HelpPlan',
    'Result', 'FollowUpDate', 'FollowUpOwner', 'Latitude', 'Longitude', 'GpsAccuracy', 'LocationSource', 'PlanItemId',
    'Status', 'CreatedAt', 'UpdatedAt', 'CreatedBy', 'UpdatedBy'],
  Photos: ['PhotoId', 'FileId', 'FileName', 'MimeType', 'Size', 'Kind', 'StudentId', 'VisitId', 'FollowUpId', 'ClassroomId', 'AcademicYear', 'Caption', 'Status', 'UploadedAt', 'UploadedBy', 'UpdatedAt'],
  VisitPlans: ['PlanId', 'Title', 'PlanDate', 'PlanTime', 'TeacherId', 'StartType', 'Note', 'Status', 'AcademicYear', 'CreatedAt', 'UpdatedAt', 'CreatedBy', 'UpdatedBy'],
  VisitPlanItems: ['ItemId', 'PlanId', 'StudentId', 'Seq', 'ItemStatus', 'VisitId', 'CreatedAt', 'UpdatedAt'],
  FollowUps: ['FollowUpId', 'StudentId', 'VisitId', 'Problem', 'HelpType', 'Owner', 'Approach', 'NextDate', 'Status', 'Logs', 'AcademicYear', 'CreatedAt', 'UpdatedAt', 'CreatedBy', 'UpdatedBy'],
  AuditLogs: ['LogId', 'Timestamp', 'Username', 'Role', 'Action', 'Entity', 'EntityId', 'Detail', 'Result']
});
const NUMERIC_COLS = ['Latitude', 'Longitude', 'GpsAccuracy', 'Number', 'Seq', 'Size'];

/* ============================== Web App ============================== */
function doGet(e) {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Student Home Care | ระบบเยี่ยมบ้านและดูแลช่วยเหลือนักเรียน')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

/**
 * สร้าง/ตรวจสอบ Sheet และหัวตาราง (เรียกซ้ำได้ ไม่ลบ ไม่เขียนทับข้อมูลเดิม)
 * เรียกใช้จาก Apps Script Editor โดยเจ้าของโปรเจกต์
 */
function setupSystem() {
  let active = '', effective = '';
  try { active = Session.getActiveUser().getEmail(); } catch (e) { }
  try { effective = Session.getEffectiveUser().getEmail(); } catch (e) { }
  if (!active || !effective || active !== effective) {
    throw new Error('setupSystem() อนุญาตเฉพาะเจ้าของโปรเจกต์ผ่าน Apps Script Editor หรือผู้ดูแลระบบผ่านหน้าตั้งค่า');
  }
  const r = setup_();
  Logger.log(JSON.stringify(r, null, 2));
  return r;
}

/* ============================== Core helpers ============================== */
let SS_ = null;
const MEMO_ = {};
const HEAD_ = {};

function appErr_(msg, code) { const e = new Error(msg); e.isApp = true; e.code = code || 'ERR'; return e; }

function handle_(fn) {
  try {
    const data = fn();
    return { ok: true, data: data === undefined ? null : data };
  } catch (e) {
    if (e && e.isApp) return { ok: false, code: e.code, error: e.message };
    console.error(e && e.stack ? e.stack : e);
    return { ok: false, code: 'SERVER', error: 'เกิดข้อผิดพลาดภายในระบบ กรุณาลองใหม่อีกครั้ง' };
  }
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) throw appErr_('ระบบกำลังบันทึกข้อมูลจากผู้ใช้อื่น กรุณาลองใหม่อีกครั้ง', 'BUSY');
  try { return fn(); } finally { lock.releaseLock(); }
}

function ss_() { if (!SS_) SS_ = SpreadsheetApp.openById(SHEET_ID); return SS_; }
function sheet_(name) {
  const sh = ss_().getSheetByName(name);
  if (!sh) throw appErr_('ฐานข้อมูลยังไม่พร้อมใช้งาน กรุณาให้ผู้ดูแลระบบรัน setupSystem()', 'SETUP');
  return sh;
}
function headers_(name) {
  if (HEAD_[name]) return HEAD_[name];
  const sh = sheet_(name);
  const lastCol = Math.max(sh.getLastColumn(), 1);
  HEAD_[name] = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  return HEAD_[name];
}
function table_(name) {
  if (MEMO_[name]) return MEMO_[name];
  const sh = sheet_(name);
  const values = sh.getDataRange().getValues();
  const headers = (values.shift() || []).map(String);
  HEAD_[name] = headers;
  const key = headers[0];
  const rows = [];
  values.forEach(function (r, i) {
    if (r[0] === '' || r[0] === null) return;
    const o = { _row: i + 2 };
    headers.forEach(function (h, j) { if (h) o[h] = cellOut_(r[j]); });
    rows.push(o);
  });
  MEMO_[name] = { headers: headers, rows: rows, sh: sh, key: key };
  return MEMO_[name];
}
function rows_(name) { return table_(name).rows; }
function cellOut_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, APP.TZ, "yyyy-MM-dd'T'HH:mm:ss");
  return v;
}
function cellIn_(h, v) {
  if (v === null || v === undefined) return '';
  if (NUMERIC_COLS.indexOf(h) >= 0) { if (v === '') return ''; const n = Number(v); return isFinite(n) ? n : ''; }
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // ป้องกัน Formula Injection
  return s;
}
function clean_(o) { const c = {}; Object.keys(o).forEach(function (k) { if (k.charAt(0) !== '_') c[k] = o[k]; }); return c; }
function findBy_(name, key, val) {
  const v = String(val);
  return rows_(name).find(function (r) { return String(r[key]) === v; }) || null;
}
function insert_(name, objs) {
  objs = Array.isArray(objs) ? objs : [objs];
  if (!objs.length) return;
  const sh = sheet_(name);
  const headers = headers_(name);
  const data = objs.map(function (o) { return headers.map(function (h) { return cellIn_(h, o[h]); }); });
  const start = sh.getLastRow() + 1;
  sh.getRange(start, 1, data.length, headers.length).setValues(data);
  if (MEMO_[name]) {
    objs.forEach(function (o, i) {
      const r = { _row: start + i };
      headers.forEach(function (h) { r[h] = o[h] === undefined ? '' : o[h]; });
      MEMO_[name].rows.push(r);
    });
  }
}
function update_(name, obj) {
  if (!obj || !obj._row) throw appErr_('ไม่พบแถวข้อมูลที่ต้องการแก้ไข');
  const headers = headers_(name);
  sheet_(name).getRange(obj._row, 1, 1, headers.length).setValues([headers.map(function (h) { return cellIn_(h, obj[h]); })]);
}
function updateMany_(name, objs) {
  if (!objs.length) return;
  if (objs.length <= 15) { objs.forEach(function (o) { update_(name, o); }); return; }
  const t = table_(name);
  const sh = t.sh;
  const lastRow = sh.getLastRow();
  const values = sh.getRange(2, 1, lastRow - 1, t.headers.length).getValues();
  objs.forEach(function (o) { values[o._row - 2] = t.headers.map(function (h) { return cellIn_(h, o[h]); }); });
  sh.getRange(2, 1, values.length, t.headers.length).setValues(values);
}

function str_(v, max, required, label) {
  let s = (v === null || v === undefined) ? '' : String(v);
  s = s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (max && s.length > max) s = s.slice(0, max);
  if (required && !s) throw appErr_('กรุณากรอก' + (label || 'ข้อมูลที่จำเป็น'));
  return s;
}
function id_(v, label) {
  const s = String(v === undefined || v === null ? '' : v);
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(s)) throw appErr_('รหัสอ้างอิงไม่ถูกต้อง' + (label ? ' (' + label + ')' : ''));
  return s;
}
function optId_(v) { return (v === undefined || v === null || v === '') ? '' : id_(v); }
function date_(v, required, label) {
  const s = String(v || '').slice(0, 10);
  if (!s) { if (required) throw appErr_('กรุณาระบุ' + (label || 'วันที่')); return ''; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || isNaN(new Date(s + 'T00:00:00').getTime())) throw appErr_((label || 'วันที่') + 'ไม่ถูกต้อง');
  return s;
}
function time_(v) { const s = String(v || ''); return /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : ''; }
function enum_(v, list, def) { return list.indexOf(v) >= 0 ? v : def; }
function bool_(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }
function int_(v, min, max, def) { const n = parseInt(v, 10); if (!isFinite(n)) return def; return Math.min(max, Math.max(min, n)); }
function loc_(l) {
  if (!l || typeof l !== 'object') throw appErr_('ไม่พบข้อมูลพิกัด');
  const lat = Number(l.lat), lng = Number(l.lng);
  if (l.lat === '' || l.lng === '' || !isFinite(lat) || !isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) throw appErr_('พิกัด Latitude/Longitude ไม่ถูกต้อง');
  if (lat === 0 && lng === 0) throw appErr_('พิกัด 0,0 ไม่ถูกต้อง');
  let acc = (l.accuracy === '' || l.accuracy === null || l.accuracy === undefined) ? '' : Number(l.accuracy);
  if (acc !== '' && (!isFinite(acc) || acc < 0)) acc = '';
  if (acc !== '') acc = Math.round(acc * 10) / 10;
  return { lat: Math.round(lat * 1e7) / 1e7, lng: Math.round(lng * 1e7) / 1e7, accuracy: acc, source: enum_(l.source, ['map', 'gps', 'manual', 'import', 'drag'], 'manual') };
}
function hasLoc_(o) {
  const a = Number(o.Latitude), b = Number(o.Longitude);
  return o.Latitude !== '' && o.Longitude !== '' && isFinite(a) && isFinite(b) && !(a === 0 && b === 0);
}
function json_(v, maxLen) {
  const out = {};
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    Object.keys(v).slice(0, 60).forEach(function (k) {
      if (!/^[A-Za-z0-9_]{1,40}$/.test(k)) return;
      const x = v[k];
      if (Array.isArray(x)) out[k] = x.slice(0, 30).map(function (y) { return str_(y, 200); });
      else out[k] = str_(x, 1500);
    });
  }
  const s = JSON.stringify(out);
  if (s.length > (maxLen || 30000)) throw appErr_('ข้อมูลยาวเกินกำหนด');
  return s;
}
function parseJson_(s, def) { try { return s ? JSON.parse(s) : def; } catch (e) { return def; } }
function newId_(p) { return p + '-' + Utilities.formatDate(new Date(), APP.TZ, 'yyMMdd') + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 10).toUpperCase(); }
function now_() { return Utilities.formatDate(new Date(), APP.TZ, "yyyy-MM-dd'T'HH:mm:ss"); }
function today_() { return Utilities.formatDate(new Date(), APP.TZ, 'yyyy-MM-dd'); }
function hex_(bytes) { return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function sha_(s) { return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8)); }
function safeEq_(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function hashPw_(pw, salt) { let h = salt + '|' + pw; for (let i = 0; i < APP.PW_ITER; i++) h = sha_(h + '|' + salt); return h; }
function randToken_() {
  const raw = Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid() + Date.now() + Math.random();
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw)).replace(/=+$/, '') + Utilities.getUuid().replace(/-/g, '');
}
function academicDefault_() {
  const d = new Date();
  const m = Number(Utilities.formatDate(d, APP.TZ, 'M'));
  const y = Number(Utilities.formatDate(d, APP.TZ, 'yyyy')) + 543;
  return { year: String(m >= 5 ? y : y - 1), semester: (m >= 5 && m <= 10) ? '1' : '2' };
}
function appUrl_() {
  if (/^https:\/\/script\.google\.com\/(a\/[^/]+\/)?macros\/s\/[A-Za-z0-9_-]+\/(exec|dev)$/.test(WEB_APP_URL)) return WEB_APP_URL;
  try { return ScriptApp.getService().getUrl() || ''; } catch (e) { return ''; }
}

/* ============================== Setup ============================== */
const DEFAULT_LEVELS_ = [
  { level: 'อนุบาล', grades: ['อ.1', 'อ.2', 'อ.3'] },
  { level: 'ประถมศึกษา', grades: ['ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6'] },
  { level: 'มัธยมศึกษาตอนต้น', grades: ['ม.1', 'ม.2', 'ม.3'] },
  { level: 'มัธยมศึกษาตอนปลาย', grades: ['ม.4', 'ม.5', 'ม.6'] }
];

function setup_() {
  return withLock_(function () {
    const ss = ss_();
    const created = [], updated = [];
    Object.keys(SCHEMA).forEach(function (name) {
      const headers = SCHEMA[name];
      let sh = ss.getSheetByName(name);
      if (!sh) { sh = ss.insertSheet(name); created.push(name); }
      const lastCol = sh.getLastColumn();
      const existing = lastCol > 0 ? sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : [];
      const nonEmpty = existing.filter(String);
      if (!nonEmpty.length) {
        sh.getRange(1, 1, 1, headers.length).setValues([headers]);
      } else {
        const missing = headers.filter(function (h) { return existing.indexOf(h) < 0; });
        if (missing.length) {
          sh.getRange(1, existing.length + 1, 1, missing.length).setValues([missing]);
          updated.push(name + ' (+' + missing.join(', ') + ')');
        }
      }
      const cols = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
      sh.getRange(1, 1, 1, cols.length).setFontWeight('bold').setBackground('#14306b').setFontColor('#ffffff');
      sh.setFrozenRows(1);
      const maxRows = sh.getMaxRows();
      if (maxRows > 1) {
        cols.forEach(function (h, i) {
          sh.getRange(2, i + 1, maxRows - 1, 1).setNumberFormat(NUMERIC_COLS.indexOf(h) >= 0 ? '0.########' : '@');
        });
      }
      delete HEAD_[name]; delete MEMO_[name];
    });
    // ค่าตั้งต้นของระบบ (เพิ่มเฉพาะ Key ที่ยังไม่มี ไม่เขียนทับ)
    const ac = academicDefault_();
    const defaults = {
      schoolName: '', schoolAddress: '', schoolPhone: '', schoolLogo: '',
      academicYear: ac.year, semester: ac.semester,
      defaultZoom: '15', defaultMapType: 'street', mapCenterMode: 'school', mapCenterLat: '', mapCenterLng: '',
      levels: JSON.stringify(DEFAULT_LEVELS_),
      reportHeader: 'รายงานระบบดูแลช่วยเหลือนักเรียน', reportSigner1: 'ครูประจำชั้น', reportSigner1Name: '',
      reportSigner2: 'ผู้อำนวยการโรงเรียน', reportSigner2Name: '',
      googleAuthOnly: 'FALSE', lowAccuracyMeters: '50',
      schoolLat: '', schoolLng: '', schoolAccuracy: '', schoolLocationSource: '', schoolLocationUpdatedAt: '', schoolLocationUpdatedBy: ''
    };
    const have = {};
    rows_('Settings').forEach(function (r) { have[r.Key] = true; });
    const add = Object.keys(defaults).filter(function (k) { return !have[k]; })
      .map(function (k) { return { Key: k, Value: defaults[k], UpdatedAt: now_(), UpdatedBy: 'setup' }; });
    if (add.length) insert_('Settings', add);
    CacheService.getScriptCache().remove('shc_settings');
    let driveOk = true, driveName = '';
    try { driveName = DriveApp.getFolderById(FOLDER_ID).getName(); } catch (e) { driveOk = false; }
    return { created: created, updated: updated, settingsAdded: add.length, driveOk: driveOk, driveFolder: driveName, at: now_() };
  });
}

/* ============================== Settings ============================== */
const SETTING_RULES_ = {
  schoolName: { max: 200 }, schoolAddress: { max: 500 }, schoolPhone: { max: 50 },
  schoolLogo: { type: 'logo' },
  academicYear: { type: 'year' }, semester: { type: 'enum', list: ['1', '2', '3'] },
  defaultZoom: { type: 'int', min: 3, max: 20 },
  defaultMapType: { type: 'enum', list: ['street', 'satellite', 'hybrid'] },
  mapCenterMode: { type: 'enum', list: ['school', 'custom'] },
  mapCenterLat: { type: 'coord', min: -90, max: 90 }, mapCenterLng: { type: 'coord', min: -180, max: 180 },
  levels: { type: 'levels' },
  reportHeader: { max: 300 }, reportSigner1: { max: 100 }, reportSigner1Name: { max: 100 },
  reportSigner2: { max: 100 }, reportSigner2Name: { max: 100 },
  googleAuthOnly: { type: 'bool' }, lowAccuracyMeters: { type: 'int', min: 5, max: 5000 }
};

function getSettings_() {
  const cache = CacheService.getScriptCache();
  const c = cache.get('shc_settings');
  if (c) return JSON.parse(c);
  const o = {};
  rows_('Settings').forEach(function (r) { o[String(r.Key)] = r.Value === null ? '' : String(r.Value); });
  try { cache.put('shc_settings', JSON.stringify(o), 300); } catch (e) { }
  return o;
}
function putSettings_(obj, by) {
  const t = table_('Settings');
  const map = {};
  t.rows.forEach(function (r) { map[r.Key] = r; });
  const ins = [];
  Object.keys(obj).forEach(function (k) {
    if (map[k]) { map[k].Value = obj[k]; map[k].UpdatedAt = now_(); map[k].UpdatedBy = by; update_('Settings', map[k]); }
    else ins.push({ Key: k, Value: obj[k], UpdatedAt: now_(), UpdatedBy: by });
  });
  if (ins.length) insert_('Settings', ins);
  CacheService.getScriptCache().remove('shc_settings');
}
function validateSetting_(k, v) {
  const r = SETTING_RULES_[k];
  if (!r) return undefined;
  switch (r.type) {
    case 'logo': {
      const s = String(v || '');
      if (!s) return '';
      if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s)) throw appErr_('ไฟล์โลโก้ไม่ถูกต้อง');
      if (s.length > 48000) throw appErr_('ไฟล์โลโก้มีขนาดใหญ่เกินไป');
      return s;
    }
    case 'year': { const s = String(v || ''); if (!/^25\d{2}$/.test(s)) throw appErr_('ปีการศึกษาต้องเป็น พ.ศ. 4 หลัก'); return s; }
    case 'enum': return enum_(String(v), r.list, r.list[0]);
    case 'int': return String(int_(v, r.min, r.max, r.min));
    case 'bool': return bool_(v) ? 'TRUE' : 'FALSE';
    case 'coord': { if (v === '' || v === null || v === undefined) return ''; const n = Number(v); if (!isFinite(n) || n < r.min || n > r.max) throw appErr_('พิกัดไม่ถูกต้อง'); return String(n); }
    case 'levels': {
      const arr = Array.isArray(v) ? v : parseJson_(v, null);
      if (!Array.isArray(arr)) throw appErr_('รูปแบบระดับชั้นไม่ถูกต้อง');
      const out = arr.slice(0, 20).map(function (x) {
        return { level: str_(x.level, 60, true, 'ชื่อระดับ'), grades: (Array.isArray(x.grades) ? x.grades : []).slice(0, 20).map(function (g) { return str_(g, 30); }).filter(String) };
      });
      return JSON.stringify(out);
    }
    default: return str_(v, r.max || 300);
  }
}

/* ============================== Session & Auth ============================== */
function sessionKey_(token) { return 'shc_ses_' + sha_(token); }

function createSession_(u) {
  const token = randToken_();
  const s = {
    uid: u.uid, role: u.role, username: u.username, name: u.name,
    teacherId: u.teacherId || '', classroomIds: u.classroomIds || [], created: Date.now()
  };
  CacheService.getScriptCache().put(sessionKey_(token), JSON.stringify(s), APP.SESSION_IDLE_SEC);
  return token;
}

function auth_(token, roles) {
  if (typeof token !== 'string' || token.length < 40 || token.length > 200 || !/^[A-Za-z0-9_-]+$/.test(token)) {
    throw appErr_('กรุณาเข้าสู่ระบบ', 'AUTH');
  }
  const cache = CacheService.getScriptCache();
  const key = sessionKey_(token);
  const raw = cache.get(key);
  if (!raw) throw appErr_('Session หมดอายุ กรุณาเข้าสู่ระบบใหม่', 'AUTH');
  const s = JSON.parse(raw);
  if (Date.now() - s.created > APP.SESSION_MAX_MS) { cache.remove(key); throw appErr_('Session หมดอายุ กรุณาเข้าสู่ระบบใหม่', 'AUTH'); }
  if (s.role !== 'admin' || s.uid !== 'ADMIN') {
    const u = userById_(s.uid);
    if (!u || !bool_(u.Active)) { cache.remove(key); throw appErr_('บัญชีถูกระงับหรือไม่พบผู้ใช้งาน', 'AUTH'); }
    s.role = enum_(u.Role, APP.ROLES, 'teacher');
    s.teacherId = String(u.TeacherId || '');
    s.classroomIds = String(u.ClassroomIds || '').split(',').map(function (x) { return x.trim(); }).filter(String);
    s.name = String(u.DisplayName || u.Username);
  }
  cache.put(key, JSON.stringify(s), APP.SESSION_IDLE_SEC); // ต่ออายุเมื่อมีการใช้งาน
  if (roles && roles.indexOf(s.role) < 0) throw appErr_('คุณไม่มีสิทธิ์ดำเนินการนี้', 'FORBIDDEN');
  return s;
}
function userById_(uid) {
  if (!uid) return null;
  const cache = CacheService.getScriptCache();
  const ck = 'shc_u_' + uid;
  const c = cache.get(ck);
  if (c) return JSON.parse(c);
  const u = findBy_('Users', 'UserId', uid);
  if (!u) return null;
  const lite = { UserId: u.UserId, Username: u.Username, DisplayName: u.DisplayName, Role: u.Role, TeacherId: u.TeacherId, ClassroomIds: u.ClassroomIds, Active: u.Active };
  cache.put(ck, JSON.stringify(lite), 60);
  return lite;
}
function publicUser_(s) { return { name: s.name, role: s.role, username: s.username, teacherId: s.teacherId }; }

function failKey_(username) { return 'shc_fail_' + sha_(String(username).toLowerCase()); }

function apiGetPublicInfo() {
  return handle_(function () {
    let st = {};
    try { st = getSettings_(); } catch (e) { st = {}; }
    return {
      appName: APP.NAME,
      schoolName: st.schoolName || '',
      schoolLogo: st.schoolLogo || '',
      googleAuthOnly: bool_(st.googleAuthOnly),
      appUrl: appUrl_()
    };
  });
}

function apiLogin(username, password) {
  return handle_(function () {
    username = str_(username, 64);
    password = (password === null || password === undefined) ? '' : String(password).slice(0, 128);
    if (!username || !password) throw appErr_('กรุณากรอกชื่อผู้ใช้และรหัสผ่าน');
    const cache = CacheService.getScriptCache();
    const fk = failKey_(username);
    const fails = Number(cache.get(fk) || 0);
    if (fails >= APP.MAX_LOGIN_FAIL) {
      audit_({ username: username, role: '' }, 'LOGIN_LOCKED', 'Auth', '', 'บัญชีถูกล็อกชั่วคราว', 'denied');
      throw appErr_('เข้าสู่ระบบผิดพลาดเกินกำหนด กรุณารอ 15 นาทีแล้วลองใหม่', 'LOCKED');
    }
    let user = null;
    if (safeEq_(username, ADMIN_USER) && safeEq_(password, ADMIN_PASSWORD)) {
      user = { uid: 'ADMIN', role: 'admin', username: ADMIN_USER, name: 'ผู้ดูแลระบบ' };
      try { sheet_('Settings'); } catch (e) { if (e.code === 'SETUP') setup_(); else throw e; }
    } else {
      let st = {};
      try { st = getSettings_(); } catch (e) { }
      const lower = username.toLowerCase();
      const u = rows_('Users').find(function (r) { return String(r.Username).toLowerCase() === lower; });
      if (u && bool_(u.Active) && u.Salt && safeEq_(hashPw_(password, u.Salt), u.PasswordHash)) {
        if (bool_(st.googleAuthOnly)) throw appErr_('ระบบกำหนดให้เข้าสู่ระบบด้วยบัญชี Google ของโรงเรียนเท่านั้น', 'GOOGLE_ONLY');
        user = {
          uid: u.UserId, role: enum_(u.Role, APP.ROLES, 'teacher'), username: u.Username, name: u.DisplayName || u.Username,
          teacherId: u.TeacherId || '', classroomIds: String(u.ClassroomIds || '').split(',').filter(String)
        };
        u.LastLoginAt = now_(); update_('Users', u);
      }
    }
    if (!user) {
      cache.put(fk, String(fails + 1), APP.LOGIN_LOCK_SEC);
      audit_({ username: username, role: '' }, 'LOGIN_FAIL', 'Auth', '', 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', 'failed');
      Utilities.sleep(700);
      const left = APP.MAX_LOGIN_FAIL - fails - 1;
      throw appErr_('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' + (left > 0 ? ' (เหลืออีก ' + left + ' ครั้ง)' : ' บัญชีถูกล็อกชั่วคราว 15 นาที'), 'LOGIN');
    }
    cache.remove(fk);
    const token = createSession_(user);
    audit_({ username: user.username, role: user.role }, 'LOGIN', 'Auth', user.uid, 'เข้าสู่ระบบด้วยชื่อผู้ใช้', 'success');
    return { token: token, user: { name: user.name, role: user.role, username: user.username, teacherId: user.teacherId || '' }, idleMinutes: APP.SESSION_IDLE_SEC / 60 };
  });
}

function apiLoginGoogle() {
  return handle_(function () {
    let email = '', owner = '';
    try { email = String(Session.getActiveUser().getEmail() || '').toLowerCase(); } catch (e) { }
    try { owner = String(Session.getEffectiveUser().getEmail() || '').toLowerCase(); } catch (e) { }
    if (!email) throw appErr_('ไม่สามารถยืนยันตัวตนด้วยบัญชี Google ได้ (บัญชีอาจอยู่นอกโดเมนโรงเรียน หรือยังไม่ได้ลงชื่อเข้าใช้ Google)', 'GOOGLE');
    let user = null;
    if (owner && email === owner) {
      user = { uid: 'ADMIN', role: 'admin', username: ADMIN_USER, name: 'ผู้ดูแลระบบ (' + email + ')' };
    } else {
      const u = rows_('Users').find(function (r) { return String(r.Email).toLowerCase() === email; });
      if (!u || !bool_(u.Active)) {
        audit_({ username: email, role: '' }, 'LOGIN_FAIL', 'Auth', '', 'บัญชี Google ไม่ได้รับอนุญาต', 'denied');
        throw appErr_('บัญชี Google นี้ยังไม่ได้รับอนุญาตให้ใช้งานระบบ กรุณาติดต่อผู้ดูแลระบบ', 'GOOGLE');
      }
      user = { uid: u.UserId, role: enum_(u.Role, APP.ROLES, 'teacher'), username: u.Username, name: u.DisplayName || u.Username, teacherId: u.TeacherId || '', classroomIds: String(u.ClassroomIds || '').split(',').filter(String) };
      u.LastLoginAt = now_(); update_('Users', u);
    }
    const token = createSession_(user);
    audit_({ username: user.username, role: user.role }, 'LOGIN', 'Auth', user.uid, 'เข้าสู่ระบบด้วยบัญชี Google', 'success');
    return { token: token, user: { name: user.name, role: user.role, username: user.username, teacherId: user.teacherId || '' }, idleMinutes: APP.SESSION_IDLE_SEC / 60 };
  });
}

function apiLogout(token) {
  return handle_(function () {
    if (typeof token === 'string' && token.length >= 40 && token.length <= 200) {
      const cache = CacheService.getScriptCache();
      const raw = cache.get(sessionKey_(token));
      if (raw) { const s = JSON.parse(raw); audit_(s, 'LOGOUT', 'Auth', s.uid, 'ออกจากระบบ', 'success'); }
      cache.remove(sessionKey_(token));
    }
    return true;
  });
}

/* ============================== Scope / Authorization ============================== */
function scope_(s) {
  if (s._scope) return s._scope;
  if (s.role !== 'teacher') { s._scope = { all: true }; return s._scope; }
  const cls = {};
  (s.classroomIds || []).forEach(function (c) { cls[c] = true; });
  if (s.teacherId) rows_('Classrooms').forEach(function (c) { if (String(c.HomeroomTeacherId) === s.teacherId && bool_(c.Active)) cls[c.ClassroomId] = true; });
  s._scope = { all: false, cls: cls, teacherId: s.teacherId };
  return s._scope;
}
function inScope_(s, st) {
  const sc = scope_(s);
  if (sc.all) return true;
  return (!!sc.teacherId && String(st.TeacherId) === sc.teacherId) || !!sc.cls[st.ClassroomId];
}
function canWrite_(s) { if (s.role === 'executive') throw appErr_('ผู้บริหารมีสิทธิ์ดูข้อมูลเท่านั้น', 'FORBIDDEN'); }
function studentsScoped_(s) { return rows_('Students').filter(function (st) { return st.Status !== 'archived' && inScope_(s, st); }); }
function studentFor_(s, id, write) {
  id_(id, 'นักเรียน');
  const st = findBy_('Students', 'StudentId', id);
  if (!st || st.Status === 'archived') throw appErr_('ไม่พบข้อมูลนักเรียน', 'NOTFOUND');
  if (!inScope_(s, st)) throw appErr_('คุณไม่มีสิทธิ์เข้าถึงข้อมูลนักเรียนรายนี้', 'FORBIDDEN');
  if (write) canWrite_(s);
  return st;
}
function classroomAllowed_(s, classroomId) {
  if (s.role === 'admin') return true;
  const sc = scope_(s);
  return !!sc.cls[classroomId];
}

/* ============================== Status / Stats ============================== */
function enrich_(list, settings) {
  const year = String(settings.academicYear || '');
  const byStu = {};
  rows_('HomeVisits').forEach(function (v) {
    if (v.Status === 'void') return;
    const x = byStu[v.StudentId] || (byStu[v.StudentId] = { count: 0, yearCount: 0, last: '', lastId: '' });
    x.count++;
    if (!year || String(v.AcademicYear) === year) x.yearCount++;
    const d = String(v.VisitDate) + 'T' + String(v.VisitTime || '00:00');
    if (d > x.last) { x.last = d; x.lastId = v.VisitId; }
  });
  const openFU = {};
  rows_('FollowUps').forEach(function (f) { if (f.Status !== APP.FU_DONE) openFU[f.StudentId] = (openFU[f.StudentId] || 0) + 1; });
  const plans = {};
  rows_('VisitPlans').forEach(function (p) { if (p.Status === 'planned' || p.Status === 'in_progress') plans[p.PlanId] = p; });
  const sched = {};
  rows_('VisitPlanItems').forEach(function (it) {
    const p = plans[it.PlanId];
    if (p && it.ItemStatus === 'pending') { if (!sched[it.StudentId] || String(p.PlanDate) < sched[it.StudentId]) sched[it.StudentId] = String(p.PlanDate); }
  });
  return list.map(function (st) {
    const o = clean_(st);
    const v = byStu[st.StudentId] || { count: 0, yearCount: 0, last: '', lastId: '' };
    o.visitCount = v.count;
    o.yearVisitCount = v.yearCount;
    o.lastVisitDate = v.last ? v.last.slice(0, 10) : '';
    o.lastVisitId = v.lastId;
    o.openFollowUps = openFU[st.StudentId] || 0;
    o.scheduledDate = sched[st.StudentId] || '';
    o.visitStatus = o.openFollowUps ? 'followup' : (v.yearCount ? 'visited' : (o.scheduledDate ? 'scheduled' : 'pending'));
    o.hasLocation = hasLoc_(st);
    return o;
  });
}
function stats_(list) {
  const s = { total: list.length, pinned: 0, unpinned: 0, visited: 0, pending: 0, scheduled: 0, followup: 0, successPct: 0 };
  list.forEach(function (x) {
    if (x.hasLocation) s.pinned++; else s.unpinned++;
    if (x.yearVisitCount > 0) s.visited++;
    if (x.visitStatus === 'pending') s.pending++;
    if (x.visitStatus === 'scheduled') s.scheduled++;
    if (x.visitStatus === 'followup') s.followup++;
  });
  s.successPct = s.total ? Math.round(s.visited / s.total * 1000) / 10 : 0;
  return s;
}
function syncStudentStatus_(studentIds, settings) {
  const ids = {};
  studentIds.forEach(function (i) { ids[i] = true; });
  const list = rows_('Students').filter(function (st) { return ids[st.StudentId]; });
  const en = enrich_(list, settings);
  const changed = [];
  en.forEach(function (e, i) {
    const st = list[i];
    if (st.VisitStatus !== e.visitStatus || String(st.LastVisitDate) !== e.lastVisitDate) {
      st.VisitStatus = e.visitStatus; st.LastVisitDate = e.lastVisitDate; changed.push(st);
    }
  });
  updateMany_('Students', changed);
}

/* ============================== Bootstrap ============================== */
function plansScoped_(s) {
  const items = {};
  rows_('VisitPlanItems').forEach(function (it) {
    if (it.ItemStatus === 'removed') return;
    (items[it.PlanId] = items[it.PlanId] || []).push({ ItemId: it.ItemId, StudentId: it.StudentId, Seq: Number(it.Seq) || 0, ItemStatus: it.ItemStatus, VisitId: it.VisitId });
  });
  return rows_('VisitPlans').filter(function (p) {
    return s.role !== 'teacher' || String(p.TeacherId) === s.teacherId || String(p.CreatedBy) === s.username;
  }).map(function (p) {
    const o = clean_(p);
    o.items = (items[p.PlanId] || []).sort(function (a, b) { return a.Seq - b.Seq; });
    return o;
  });
}
function followUpsScoped_(s) {
  const allowed = {};
  studentsScoped_(s).forEach(function (st) { allowed[st.StudentId] = true; });
  return rows_('FollowUps').filter(function (f) { return allowed[f.StudentId]; }).map(function (f) {
    const o = clean_(f); o.Logs = parseJson_(f.Logs, []); return o;
  });
}
function teachersLite_() {
  return rows_('Teachers').map(function (t) {
    return { TeacherId: t.TeacherId, Prefix: t.Prefix, FirstName: t.FirstName, LastName: t.LastName, Position: t.Position, Phone: t.Phone, Email: t.Email, Active: bool_(t.Active) };
  });
}
function classroomsAll_() { return rows_('Classrooms').map(function (c) { const o = clean_(c); o.Active = bool_(c.Active); return o; }); }

function apiBootstrap(token) {
  return handle_(function () {
    const s = auth_(token);
    const settings = getSettings_();
    const students = enrich_(studentsScoped_(s), settings);
    return {
      user: publicUser_(s),
      settings: settings,
      appUrl: appUrl_(),
      students: students,
      stats: stats_(students),
      classrooms: classroomsAll_(),
      teachers: teachersLite_(),
      plans: plansScoped_(s),
      followUps: followUpsScoped_(s),
      serverTime: now_()
    };
  });
}

/* ============================== Students ============================== */
function apiSaveStudent(token, d) {
  return handle_(function () {
    const s = auth_(token, ['admin', 'teacher']);
    if (!d || typeof d !== 'object') throw appErr_('ข้อมูลไม่ถูกต้อง');
    return withLock_(function () {
      const settings = getSettings_();
      const code = str_(d.StudentCode, 30, true, 'รหัสนักเรียน');
      const classroomId = id_(d.ClassroomId, 'ห้องเรียน');
      const cr = findBy_('Classrooms', 'ClassroomId', classroomId);
      if (!cr) throw appErr_('ไม่พบห้องเรียนที่เลือก');
      if (!classroomAllowed_(s, classroomId)) throw appErr_('คุณไม่มีสิทธิ์เพิ่ม/แก้ไขนักเรียนในห้องเรียนนี้', 'FORBIDDEN');
      const year = str_(d.AcademicYear || settings.academicYear, 4);
      const dup = rows_('Students').find(function (r) {
        return r.Status !== 'archived' && String(r.StudentCode) === code && String(r.AcademicYear) === year && r.StudentId !== d.StudentId;
      });
      if (dup) throw appErr_('รหัสนักเรียน ' + code + ' มีอยู่แล้วในปีการศึกษา ' + year, 'DUPLICATE');
      const fields = {
        StudentCode: code, Number: d.Number === '' || d.Number === undefined ? '' : int_(d.Number, 0, 999, ''),
        Prefix: str_(d.Prefix, 30), FirstName: str_(d.FirstName, 100, true, 'ชื่อ'), LastName: str_(d.LastName, 100, true, 'นามสกุล'),
        ClassroomId: classroomId, AcademicYear: year,
        TeacherId: s.role === 'admin' ? optId_(d.TeacherId || cr.HomeroomTeacherId) : (s.teacherId || String(cr.HomeroomTeacherId || '')),
        GuardianName: str_(d.GuardianName, 150), GuardianRelation: str_(d.GuardianRelation, 50), GuardianOccupation: str_(d.GuardianOccupation, 100),
        Phone: str_(d.Phone, 30).replace(/[^0-9+\-, ]/g, ''), Address: str_(d.Address, 500), Note: str_(d.Note, 1000)
      };
      let st;
      if (d.StudentId) {
        st = studentFor_(s, d.StudentId, true);
        Object.assign(st, fields, { UpdatedAt: now_(), UpdatedBy: s.username });
        update_('Students', st);
        audit_(s, 'UPDATE', 'Student', st.StudentId, code, 'success');
      } else {
        st = Object.assign({ StudentId: newId_('STU'), PhotoId: '', Latitude: '', Longitude: '', GpsAccuracy: '', LocationSource: '', LocationUpdatedAt: '', LocationUpdatedBy: '', VisitStatus: 'pending', LastVisitDate: '', Status: 'active', CreatedAt: now_(), UpdatedAt: now_(), CreatedBy: s.username, UpdatedBy: s.username }, fields);
        if (d.location) {
          const l = loc_(d.location);
          Object.assign(st, { Latitude: l.lat, Longitude: l.lng, GpsAccuracy: l.accuracy, LocationSource: l.source, LocationUpdatedAt: now_(), LocationUpdatedBy: s.username });
        }
        insert_('Students', st);
        audit_(s, 'CREATE', 'Student', st.StudentId, code, 'success');
      }
      return enrich_([st], settings)[0];
    });
  });
}

function apiDeleteStudent(token, id) {
  return handle_(function () {
    const s = auth_(token, ['admin', 'teacher']);
    return withLock_(function () {
      const st = studentFor_(s, id, true);
      st.Status = 'archived'; st.UpdatedAt = now_(); st.UpdatedBy = s.username;
      update_('Students', st);
      audit_(s, 'ARCHIVE', 'Student', st.StudentId, st.StudentCode, 'success');
      return true;
    });
  });
}

function apiImportStudents(token, list) {
  return handle_(function () {
    const s = auth_(token, ['admin', 'teacher']);
    if (!Array.isArray(list) || !list.length) throw appErr_('ไม่พบข้อมูลสำหรับนำเข้า');
    if (list.length > 2000) throw appErr_('นำเข้าได้ไม่เกิน 2,000 รายการต่อครั้ง');
    return withLock_(function () {
      const settings = getSettings_();
      const classrooms = {};
      rows_('Classrooms').forEach(function (c) { if (bool_(c.Active)) { classrooms[c.ClassroomId] = c; classrooms['name:' + String(c.DisplayName).replace(/\s/g, '')] = c; } });
      const exists = {};
      rows_('Students').forEach(function (r) { if (r.Status !== 'archived') exists[r.AcademicYear + '|' + r.StudentCode] = true; });
      const ins = [], skipped = [];
      list.forEach(function (d, i) {
        try {
          const code = str_(d.StudentCode, 30, true, 'รหัสนักเรียน');
          const cr = classrooms[d.ClassroomId] || classrooms['name:' + String(d.ClassroomName || '').replace(/\s/g, '')];
          if (!cr) throw appErr_('ไม่พบห้องเรียน');
          if (!classroomAllowed_(s, cr.ClassroomId)) throw appErr_('ไม่มีสิทธิ์ในห้องเรียนนี้');
          const year = str_(d.AcademicYear || settings.academicYear, 4);
          if (exists[year + '|' + code]) throw appErr_('รหัสซ้ำ');
          const st = {
            StudentId: newId_('STU'), StudentCode: code, Number: d.Number === '' || d.Number === undefined ? '' : int_(d.Number, 0, 999, ''),
            Prefix: str_(d.Prefix, 30), FirstName: str_(d.FirstName, 100, true, 'ชื่อ'), LastName: str_(d.LastName, 100, true, 'นามสกุล'),
            PhotoId: '', ClassroomId: cr.ClassroomId, AcademicYear: year, TeacherId: s.role === 'admin' ? String(cr.HomeroomTeacherId || '') : s.teacherId,
            GuardianName: str_(d.GuardianName, 150), GuardianRelation: str_(d.GuardianRelation, 50), GuardianOccupation: str_(d.GuardianOccupation, 100),
            Phone: str_(d.Phone, 30).replace(/[^0-9+\-, ]/g, ''), Address: str_(d.Address, 500),
            Latitude: '', Longitude: '', GpsAccuracy: '', LocationSource: '', LocationUpdatedAt: '', LocationUpdatedBy: '',
            VisitStatus: 'pending', LastVisitDate: '', Note: str_(d.Note, 1000), Status: 'active',
            CreatedAt: now_(), UpdatedAt: now_(), CreatedBy: s.username, UpdatedBy: s.username
          };
          if (d.Latitude !== undefined && d.Latitude !== '' && d.Longitude !== undefined && d.Longitude !== '') {
            const l = loc_({ lat: d.Latitude, lng: d.Longitude, source: 'import' });
            Object.assign(st, { Latitude: l.lat, Longitude: l.lng, LocationSource: 'import', LocationUpdatedAt: now_(), LocationUpdatedBy: s.username });
          }
          exists[year + '|' + code] = true;
          ins.push(st);
        } catch (e) { skipped.push({ row: i + 1, code: d && d.StudentCode, reason: e.isApp ? e.message : 'ข้อมูลไม่ถูกต้อง' }); }
      });
      insert_('Students', ins);
      audit_(s, 'IMPORT', 'Student', '', 'นำเข้า ' + ins.length + ' ข้าม ' + skipped.length, 'success');
      return { inserted: ins.length, skipped: skipped };
    });
  });
}

/* ============================== Locations ============================== */
function apiSaveStudentLocation(token, studentId, loc) {
  return handle_(function () {
    const s = auth_(token, ['admin', 'teacher']);
    const l = loc_(loc);
    return withLock_(function () {
      const st = studentFor_(s, studentId, true);
      const old = hasLoc_(st) ? (st.Latitude + ',' + st.Longitude) : '-';
      Object.assign(st, { Latitude: l.lat, Longitude: l.lng, GpsAccuracy: l.accuracy, LocationSource: l.source, LocationUpdatedAt: now_(), LocationUpdatedBy: s.username, UpdatedAt: now_(), UpdatedBy: s.username });
      update_('Students', st);
      audit_(s, 'SET_LOCATION', 'Student', st.StudentId, 'จาก ' + old + ' เป็น ' + l.lat + ',' + l.lng + ' (' + l.source + (l.accuracy !== '' ? ' ±' + l.accuracy + 'm' : '') + ')', 'success');
      return enrich_([st], getSettings_())[0];
    });
  });
}

function apiClearStudentLocation(token, studentId) {
  return handle_(function () {
    const s = auth_(token, ['admin', 'teacher']);
    return withLock_(function () {
      const st = studentFor_(s, studentId, true);
      const old = st.Latitude + ',' + st.Longitude;
      Object.assign(st, { Latitude: '', Longitude: '', GpsAccuracy: '', LocationSource: '', LocationUpdatedAt: now_(), LocationUpdatedBy: s.username, UpdatedAt: now_(), UpdatedBy: s.username });
      update_('Students', st);
      audit_(s, 'CLEAR_LOCATION', 'Student', st.StudentId, 'ลบหมุดเดิม ' + old, 'success');
      return enrich_([st], getSettings_())[0];
    });
  });
}

function apiImportLocations(token, list) {
  return handle_(function () {
    const s = auth_(token, ['admin', 'teacher']);
    if (!Array.isArray(list) || !list.length) throw appErr_('ไม่พบข้อมูลสำหรับนำเข้า');
    if (list.length > 3000) throw appErr_('นำเข้าได้ไม่เกิน 3,000 รายการต่อครั้ง');
    return withLock_(function () {
      const settings = getSettings_();
      const byCode = {};
      studentsScoped_(s).forEach(function (st) { if (String(st.AcademicYear) === String(settings.academicYear) || !byCode[st.StudentCode]) byCode[String(st.StudentCode)] = st; });
      const changed = [], notFound = [], invalid = [];
      list.forEach(function (d, i) {
        const code = str_(d.StudentCode, 30);
        const st = byCode[code];
        if (!st) { notFound.push(code || ('แถว ' + (i + 1))); return; }
        try {
          const l = loc_({ lat: d.Latitude, lng: d.Longitude, accuracy: d.GpsAccuracy, source: 'import' });
          Object.assign(st, { Latitude: l.lat, Longitude: l.lng, GpsAccuracy: l.accuracy, LocationSource: 'import', LocationUpdatedAt: now_(), LocationUpdatedBy: s.username, UpdatedAt: now_(), UpdatedBy: s.username });
          changed.push(st);
        } catch (e) { invalid.push(code); }
      });
      updateMany_('Students', changed);
      audit_(s, 'IMPORT_LOCATION', 'Student', '', 'อัปเดต ' + changed.length + ' ไม่พบ ' + notFound.length + ' ผิดรูปแบบ ' + invalid.length, 'success');
      return { updated: changed.length, notFound: notFound, invalid: invalid };
    });
  });
}

function apiSaveSchoolLocation(token, loc) {
  return handle_(function () {
    const s = auth_(token, ['admin']);
    const l = loc_(loc);
    return withLock_(function () {
      putSettings_({ schoolLat: String(l.lat), schoolLng: String(l.lng), schoolAccuracy: String(l.accuracy), schoolLocationSource: l.source, schoolLocationUpdatedAt: now_(), schoolLocationUpdatedBy: s.username }, s.username);
      audit_(s, 'SET_SCHOOL_LOCATION', 'Settings', 'school', l.lat + ',' + l.lng + ' (' + l.source + ')', 'success');
      return getSettings_();
    });
  });
}

function apiSaveSettings(token, obj) {
  return handle_(function () {
    const s = auth_(token, ['admin']);
    if (!obj || typeof obj !== 'object') throw appErr_('ข้อมูลไม่ถูกต้อง');
    const clean = {};
    Object.keys(obj).forEach(function (k) { const v = validateSetting_(k, obj[k]); if (v !== undefined) clean[k] = v; });
    if (!Object.keys(clean).length) throw appErr_('ไม่มีข้อมูลที่ต้องบันทึก');
    return withLock_(function () {
      putSettings_(clean, s.username);
      audit_(s, 'UPDATE', 'Settings', '', Object.keys(clean).join(', '), 'success');
      return getSettings_();
    });
  });
}

function apiSetupSystem(token) {
  return handle_(function () {
    const s = auth_(token, ['admin']);
    const r = setup_();
    audit_(s, 'SETUP', 'System', '', JSON.stringify(r), 'success');
    return r;
  });
}

/* ============================== Home Visits ============================== */
function visitOut_(v, full) {
  const o = clean_(v);
  if (full) {
    o.FamilyData = parseJson_(v.FamilyData, {});
    o.HousingData = parseJson_(v.HousingData, {});
    o.BehaviorData = parseJson_(v.BehaviorData, {});
  } else {
    delete o.FamilyData; delete o.HousingData; delete o.BehaviorData;
  }
  return o;
}

function apiListVisits(token, f) {
  return handle_(function () {
    const s = auth_(token);
    f = f || {};
    const allowed = {};
    studentsScoped_(s).forEach(function (st) { allowed[st.StudentId] = st; });
    const from = f.from ? date_(f.from) : '', to = f.to ? date_(f.to) : '';
    const list = rows_('HomeVisits').filter(function (v) {
      if (v.Status === 'void' || !allowed[v.StudentId]) return false;
      if (f.studentId && v.StudentId !== f.studentId) return false;
      if (f.academicYear && String(v.AcademicYear) !== String(f.academicYear)) return false;
      if (f.classroomId && allowed[v.StudentId].ClassroomId !== f.classroomId) return false;
      if (from && String(v.VisitDate) < from) return false;
      if (to && String(v.VisitDate) > to) return false;
      if (f.result && v.Result !== f.result) return false;
      return true;
    }).map(function (v) { return visitOut_(v, false); })
      .sort(function (a, b) { return String(b.VisitDate + b.VisitTime).localeCompare(String(a.VisitDate + a.VisitTime)); });
    return list;
  });
}

function apiGetVisit(token, visitId) {
  return handle_(function () {
    const s = auth_(token);
    id_(visitId, 'การเยี่ยมบ้าน');
    const v = findBy_('HomeVisits', 'VisitId', visitId);
    if (!v || v.Status === 'void') throw appErr_('ไม่พบข้อมูลการเยี่ยมบ้าน', 'NOTFOUND');
    studentFor_(s, v.StudentId, false);
    const photos = rows_('Photos').filter(function (p) { return p.VisitId === visitId && p.Status !== 'deleted'; }).map(clean_);
    const o = visitOut_(v, true);
    o.photos = photos;
    return o;
  });
}

function apiSaveVisit(token, d) {
  return handle_(function () {
    const s = auth_(token, ['admin', 'teacher']);
    if (!d || typeof d !== 'object') throw appErr_('ข้อมูลไม่ถูกต้อง');
    return withLock_(function () {
      const settings = getSettings_();
      const st = studentFor_(s, d.StudentId, true);
      const result = enum_(d.Result, ['visited', 'followup'], 'visited');
      const fields = {
        VisitDate: date_(d.VisitDate, true, 'วันที่เยี่ยมบ้าน'), VisitTime: time_(d.VisitTime),
        InformantName: str_(d.InformantName, 150), InformantRelation: str_(d.InformantRelation, 50),
        FamilyData: json_(d.FamilyData), HousingData: json_(d.HousingData), BehaviorData: json_(d.BehaviorData),
        HealthNote: str_(d.HealthNote, 2000), NeedsNote: str_(d.NeedsNote, 2000),
        Observation: str_(d.Observation, 3000), Strengths: str_(d.Strengths, 2000), Problems: str_(d.Problems, 3000), HelpPlan: str_(d.HelpPlan, 3000),
        Result: result, FollowUpDate: date_(d.FollowUpDate, false, 'วันที่นัดหมายติดตาม'), FollowUpOwner: str_(d.FollowUpOwner, 150)
      };
      if (fields.VisitDate > today_()) throw appErr_('วันที่เยี่ยมบ้านต้องไม่เกินวันปัจจุบัน');
      if (d.location) {
        const l = loc_(d.location);
        Object.assign(fields, { Latitude: l.lat, Longitude: l.lng, GpsAccuracy: l.accuracy, LocationSource: l.source });
        if (d.updateHomeLocation) {
          Object.assign(st, { Latitude: l.lat, Longitude: l.lng, GpsAccuracy: l.accuracy, LocationSource: l.source, LocationUpdatedAt: now_(), LocationUpdatedBy: s.username });
          audit_(s, 'SET_LOCATION', 'Student', st.StudentId, 'จากแบบบันทึกเยี่ยมบ้าน ' + l.lat + ',' + l.lng, 'success');
        }
      }
      let v;
      if (d.VisitId) {
        v = findBy_('HomeVisits', 'VisitId', id_(d.VisitId));
        if (!v || v.Status === 'void' || v.StudentId !== st.StudentId) throw appErr_('ไม่พบข้อมูลการเยี่ยมบ้าน', 'NOTFOUND');
        if (s.role !== 'admin' && v.CreatedBy !== s.username && !inScope_(s, st)) throw appErr_('ไม่มีสิทธิ์แก้ไขบันทึกนี้', 'FORBIDDEN');
        Object.assign(v, fields, { UpdatedAt: now_(), UpdatedBy: s.username });
        update_('HomeVisits', v);
        audit_(s, 'UPDATE', 'HomeVisit', v.VisitId, st.StudentCode, 'success');
      } else {
        v = Object.assign({
          VisitId: newId_('HV'), StudentId: st.StudentId, AcademicYear: settings.academicYear, Semester: settings.semester,
          TeacherId: s.teacherId || st.TeacherId || '', VisitorName: s.name, Latitude: '', Longitude: '', GpsAccuracy: '', LocationSource: '',
          PlanItemId: optId_(d.PlanItemId), Status: 'active', CreatedAt: now_(), UpdatedAt: now_(), CreatedBy: s.username, UpdatedBy: s.username
        }, fields);
        insert_('HomeVisits', v);
        audit_(s, 'CREATE', 'HomeVisit', v.VisitId, st.StudentCode, 'success');
        if (v.PlanItemId) {
          const it = findBy_('VisitPlanItems', 'ItemId', v.PlanItemId);
          if (it && it.StudentId === st.StudentId) { it.ItemStatus = 'visited'; it.VisitId = v.VisitId; it.UpdatedAt = now_(); update_('VisitPlanItems', it); }
        }
      }
      if (result === 'followup') {
        const open = rows_('FollowUps').find(function (fu) { return fu.StudentId === st.StudentId && fu.Status !== APP.FU_DONE; });
        if (!open) {
          insert_('FollowUps', {
            FollowUpId: newId_('FU'), StudentId: st.StudentId, VisitId: v.VisitId, Problem: fields.Problems || 'พบจากการเยี่ยมบ้าน',
            HelpType: '', Owner: fields.FollowUpOwner || s.name, Approach: fields.HelpPlan, NextDate: fields.FollowUpDate,
            Status: fields.FollowUpDate ? 'นัดหมายติดตาม' : 'รอดำเนินการ',
            Logs: JSON.stringify([{ at: now_(), by: s.name, date: fields.VisitDate, action: 'เปิดเรื่องจากการเยี่ยมบ้าน', result: '', status: 'รอดำเนินการ' }]),
            AcademicYear: settings.academicYear, CreatedAt: now_(), UpdatedAt: now_(), CreatedBy: s.username, UpdatedBy: s.username
          });
        }
      }
      st.UpdatedAt = now_(); st.UpdatedBy = s.username;
      update_('Students', st);
      syncStudentStatus_([st.StudentId], settings);
      return { VisitId: v.VisitId, student: enrich_([findBy_('Students', 'StudentId', st.StudentId)], settings)[0] };
    });
  });
}

function apiVoidVisit(token, visitId) {
  return handle_(function () {
    const s = auth_(token, ['admin', 'teacher']);
    return withLock_(function () {
      const v = findBy_('HomeVisits', 'VisitId', id_(visitId));
      if (!v || v.Status === 'void') throw appErr_('ไม่พบข้อมูลการเยี่ยมบ้าน', 'NOTFOUND');
      studentFor_(s, v.StudentId, true);
      if (s.role !== 'admin' && v.CreatedBy !== s.username) throw appErr_('ยกเลิกได้เฉพาะบันทึกของตนเอง', 'FORBIDDEN');
      v.Status = 'void'; v.UpdatedAt = now_(); v.UpdatedBy = s.username;
      update_('HomeVisits', v);
      syncStudentStatus_([v.StudentId], getSettings_());
      audit_(s, 'VOID', 'HomeVisit', v.VisitId, '', 'success');
      return true;
    });
  });
}

/* ============================== Photos & Drive ============================== */
function safeName_(s) { return String(s || '-').replace(/[\\/:*?"<>|#%]/g, '_').slice(0, 80) || '-'; }
function subFolder_(parent, name) { const it = parent.getFoldersByName(name); return it.hasNext() ? it.next() : parent.createFolder(name); }
function rootFolder_() {
  try { return DriveApp.getFolderById(FOLDER_ID); } catch (e) { throw appErr_('ไม่สามารถเข้าถึงโฟลเดอร์ Google Drive ของระบบได้', 'DRIVE'); }
}
function inRoot_(file) {
  const cache = CacheService.getScriptCache();
  const queue = [];
  const ps = file.getParents();
  while (ps.hasNext()) queue.push({ f: ps.next(), d: 0 });
  while (queue.length) {
    const x = queue.shift();
    const id = x.f.getId();
    if (id === FOLDER_ID || cache.get('shc_okf_' + id)) { cache.put('shc_okf_' + id, '1', 21600); return true; }
    if (x.d < 7) { const pp = x.f.getParents(); while (pp.hasNext()) queue.push({ f: pp.next(), d: x.d + 1 }); }
  }
  return false;
}

function apiUploadPhoto(token, meta, dataUrl) {
  return handle_(function () {
    const s = auth_(token, ['admin', 'teacher']);
    meta = meta || {};
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
    if (!m) throw appErr_('รองรับเฉพาะไฟล์รูปภาพ JPG, PNG หรือ WEBP');
    const bytes = Utilities.base64Decode(m[2]);
    if (bytes.length > APP.MAX_IMAGE_BYTES) throw appErr_('ไฟล์รูปภาพมีขนาดเกิน 6 MB');
    // ตรวจ Magic Number ของไฟล์
    const b0 = bytes[0] & 255, b1 = bytes[1] & 255;
    const okMagic = (m[1] === 'image/jpeg' && b0 === 0xFF && b1 === 0xD8) || (m[1] === 'image/png' && b0 === 0x89 && b1 === 0x50) || (m[1] === 'image/webp' && b0 === 0x52 && b1 === 0x49);
    if (!okMagic) throw appErr_('เนื้อหาไฟล์ไม่ตรงกับประเภทรูปภาพ');
    const kind = enum_(meta.Kind, ['visit', 'profile', 'followup', 'student'], 'student');
    const st = studentFor_(s, meta.StudentId, true);
    const settings = getSettings_();
    const visitId = optId_(meta.VisitId), fuId = optId_(meta.FollowUpId);
    if (visitId) { const v = findBy_('HomeVisits', 'VisitId', visitId); if (!v || v.StudentId !== st.StudentId) throw appErr_('ไม่พบบันทึกเยี่ยมบ้านที่อ้างอิง'); }
    if (fuId) { const f = findBy_('FollowUps', 'FollowUpId', fuId); if (!f || f.StudentId !== st.StudentId) throw appErr_('ไม่พบเรื่องติดตามที่อ้างอิง'); }
    const cr = findBy_('Classrooms', 'ClassroomId', st.ClassroomId);
    const ext = m[1] === 'image/png' ? 'png' : (m[1] === 'image/webp' ? 'webp' : 'jpg');
    const photoId = newId_('IMG');
    const fileName = safeName_(st.StudentCode) + '_' + photoId + '.' + ext;
    const leaf = kind === 'visit' ? (visitId || 'visit-misc') : kind === 'followup' ? (fuId || 'followup-misc') : 'profile';
    let folder = rootFolder_();
    [safeName_(st.AcademicYear || settings.academicYear), safeName_(cr ? (cr.Grade || cr.Level) : 'ไม่ระบุชั้น'), safeName_(cr ? cr.DisplayName : 'ไม่ระบุห้อง'), safeName_(st.StudentCode), safeName_(leaf)]
      .forEach(function (n) { folder = subFolder_(folder, n); });
    const file = folder.createFile(Utilities.newBlob(bytes, m[1], fileName));
    try { file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); } catch (e) { }
    file.setDescription('Student Home Care | ' + st.StudentCode + ' | ' + kind);
    const row = {
      PhotoId: photoId, FileId: file.getId(), FileName: fileName, MimeType: m[1], Size: bytes.length, Kind: kind,
      StudentId: st.StudentId, VisitId: visitId, FollowUpId: fuId, ClassroomId: st.ClassroomId, AcademicYear: st.AcademicYear || settings.academicYear,
      Caption: str_(meta.Caption, 300), Status: 'active', UploadedAt: now_(), UploadedBy: s.username, UpdatedAt: now_()
    };
    withLock_(function () {
      insert_('Photos', row);
      if (kind === 'profile') { st.PhotoId = photoId; st.UpdatedAt = now_(); update_('Students', st); }
    });
    audit_(s, 'UPLOAD', 'Photo', photoId, st.StudentCode + ' ' + kind, 'success');
    return row;
  });
}

function apiGetPhotos(token, ids, size) {
  return handle_(function () {
    const s = auth_(token);
    if (!Array.isArray(ids)) throw appErr_('ข้อมูลไม่ถูกต้อง');
    ids = ids.slice(0, 24);
    const out = {};
    ids.forEach(function (pid) {
      try {
        id_(pid);
        const p = findBy_('Photos', 'PhotoId', pid);
        if (!p || p.Status === 'deleted') return;
        const st = findBy_('Students', 'StudentId', p.StudentId);
        if (!st || !inScope_(s, st)) return;
        const file = DriveApp.getFileById(p.FileId);
        if (!inRoot_(file)) return;
        let blob = null;
        if (size === 'thumb') { try { blob = file.getThumbnail(); } catch (e) { blob = null; } }
        if (!blob) { if (file.getSize() > 4 * 1024 * 1024 && size === 'thumb') return; blob = file.getBlob(); }
        out[pid] = 'data:' + (blob.getContentType() || p.MimeType) + ';base64,' + Utilities.base64Encode(blob.getBytes());
      } catch (e) { console.warn('photo ' + pid + ': ' + e); }
    });
    return out;
  });
}

function apiListPhotos(token, f) {
  return handle_(function () {
    const s = auth_(token);
    f = f || {};
    const allowed = {};
    studentsScoped_(s).forEach(function (st) { allowed[st.StudentId] = st; });
    const from = f.from ? date_(f.from) : '', to = f.to ? date_(f.to) : '';
    const visits = {};
    rows_('HomeVisits').forEach(function (v) { visits[v.VisitId] = v.VisitDate; });
    return rows_('Photos').filter(function (p) {
      if (p.Status === 'deleted' || !allowed[p.StudentId]) return false;
      if (f.studentId && p.StudentId !== f.studentId) return false;
      if (f.visitId && p.VisitId !== f.visitId) return false;
      if (f.followUpId && p.FollowUpId !== f.followUpId) return false;
      if (f.classroomId && allowed[p.StudentId].ClassroomId !== f.classroomId) return false;
      const d = String(visits[p.VisitId] || p.UploadedAt).slice(0, 10);
      if (from && d < from) return false;
      if (to && d > to) return false;
      return true;
    }).map(function (p) { const o = clean_(p); o.VisitDate = visits[p.VisitId] || ''; delete o.FileId; return o; })
      .sort(function (a, b) { return String(b.UploadedAt).localeCompare(String(a.UploadedAt)); });
  });
}

function photoFor_(s, photoId) {
  const p = findBy_('Photos', 'PhotoId', id_(photoId));
  if (!p || p.Status === 'deleted') throw appErr_('ไม่พบรูปภาพ', 'NOTFOUND');
  studentFor_(s, p.StudentId, true);
  return p;
}
function apiUpdatePhoto(token, photoId, caption) {
  return handle_(function () {
    const s = auth_(token, ['admin', 'teacher']);
    return withLock_(function () {
      const p = photoFor_(s, photoId);
      p.Caption = str_(caption, 300); p.UpdatedAt = now_();
      update_('Photos', p);
      audit_(s, 'UPDATE', 'Photo', p.PhotoId, 'แก้ไขคำอธิบาย', 'success');
      return clean_(p);
    });
  });
}
function apiDeletePhoto(token, photoId) {
  return handle_(function () {
    const s = auth_(token, ['admin', 'teacher']);
    return withLock_(function () {
      const p = photoFor_(s, photoId);
      try { const f = DriveApp.getFileById(p.FileId); if (inRoot_(f)) f.setTrashed(true); } catch (e) { }
      p.Status = 'deleted'; p.UpdatedAt = now_();
      update_('Photos', p);
      const st = findBy_('Students', 'StudentId', p.StudentId);
      if (st && st.PhotoId === p.PhotoId) { st.PhotoId = ''; update_('Students', st); }
      audit_(s, 'DELETE', 'Photo', p.PhotoId, '', 'success');
      return true;
    });
  });
}

/* ============================== Visit Plans ============================== */
function planFor_(s, planId) {
  const p = findBy_('VisitPlans', 'PlanId', id_(planId));
  if (!p) throw appErr_('ไม่พบแผนเยี่ยมบ้าน', 'NOTFOUND');
  if (s.role === 'teacher' && String(p.TeacherId) !== s.teacherId && p.CreatedBy !== s.username) throw appErr_('ไม่มีสิทธิ์จัดการแผนนี้', 'FORBIDDEN');
  return p;
}
function apiSavePlan(token, d) {
  return handle_(function () {
    const s = auth_(token, ['admin', 'teacher']);
    if (!d || typeof d !== 'object') throw appErr_('ข้อมูลไม่ถูกต้อง');
    const ids = Array.isArray(d.items) ? d.items.slice(0, 100) : [];
    if (!ids.length) throw appErr_('กรุณาเลือกบ้านนักเรียนอย่างน้อย 1 หลัง');
    return withLock_(function () {
      ids.forEach(function (sid) { studentFor_(s, sid, true); });
      const fields = {
        Title: str_(d.Title, 150, true, 'ชื่อแผน'), PlanDate: date_(d.PlanDate, true, 'วันที่'), PlanTime: time_(d.PlanTime),
        TeacherId: s.role === 'admin' ? optId_(d.TeacherId) : s.teacherId,
        StartType: enum_(d.StartType, ['school', 'current'], 'school'), Note: str_(d.Note, 1000)
      };
      let p;
      if (d.PlanId) {
        p = planFor_(s, d.PlanId);
        if (p.Status === 'closed' || p.Status === 'cancelled') throw appErr_('แผนนี้ปิดหรือยกเลิกแล้ว');
        Object.assign(p, fields, { UpdatedAt: now_(), UpdatedBy: s.username });
        update_('VisitPlans', p);
      } else {
        p = Object.assign({ PlanId: newId_('PLN'), Status: 'planned', AcademicYear: getSettings_().academicYear, CreatedAt: now_(), UpdatedAt: now_(), CreatedBy: s.username, UpdatedBy: s.username }, fields);
        insert_('VisitPlans', p);
      }
      const existing = {};
      rows_('VisitPlanItems').forEach(function (it) { if (it.PlanId === p.PlanId) existing[it.StudentId] = it; });
      const ins = [], upd = [];
      ids.forEach(function (sid, i) {
        const it = existing[sid];
        if (it) { it.Seq = i + 1; if (it.ItemStatus === 'removed') it.ItemStatus = 'pending'; it.UpdatedAt = now_(); upd.push(it); delete existing[sid]; }
        else ins.push({ ItemId: newId_('PIT'), PlanId: p.PlanId, StudentId: sid, Seq: i + 1, ItemStatus: 'pending', VisitId: '', CreatedAt: now_(), UpdatedAt: now_() });
      });
      Object.keys(existing).forEach(function (k) { const it = existing[k]; if (it.ItemStatus !== 'removed') { it.ItemStatus = 'removed'; it.UpdatedAt = now_(); upd.push(it); } });
      updateMany_('VisitPlanItems', upd);
      insert_('VisitPlanItems', ins);
      audit_(s, d.PlanId ? 'UPDATE' : 'CREATE', 'VisitPlan', p.PlanId, fields.Title + ' (' + ids.length + ' หลัง)', 'success');
      return p.PlanId;
    });
  });
}
function apiSetPlanStatus(token, planId, status) {
  return handle_(function () {
    const s = auth_(token, ['admin', 'teacher']);
    status = enum_(status, ['planned', 'in_progress', 'closed', 'cancelled'], '');
    if (!status) throw appErr_('สถานะไม่ถูกต้อง');
    return withLock_(function () {
      const p = planFor_(s, planId);
      p.Status = status; p.UpdatedAt = now_(); p.UpdatedBy = s.username;
      update_('VisitPlans', p);
      audit_(s, 'STATUS', 'VisitPlan', p.PlanId, status, 'success');
      return true;
    });
  });
}
function apiSetPlanItemStatus(token, itemId, status) {
  return handle_(function () {
    const s = auth_(token, ['admin', 'teacher']);
    status = enum_(status, ['pending', 'visited', 'skipped'], '');
    if (!status) throw appErr_('สถานะไม่ถูกต้อง');
    return withLock_(function () {
      const it = findBy_('VisitPlanItems', 'ItemId', id_(itemId));
      if (!it) throw appErr_('ไม่พบรายการ', 'NOTFOUND');
      planFor_(s, it.PlanId);
      it.ItemStatus = status; it.UpdatedAt = now_();
      update_('VisitPlanItems', it);
      return true;
    });
  });
}

/* ============================== Follow-ups ============================== */
function apiSaveFollowUp(token, d) {
  return handle_(function () {
    const s = auth_(token, ['admin', 'teacher']);
    if (!d || typeof d !== 'object') throw appErr_('ข้อมูลไม่ถูกต้อง');
    return withLock_(function () {
      const st = studentFor_(s, d.StudentId, true);
      const fields = {
        Problem: str_(d.Problem, 3000, true, 'ปัญหา/ความต้องการช่วยเหลือ'), HelpType: str_(d.HelpType, 100), Owner: str_(d.Owner, 150),
        Approach: str_(d.Approach, 3000), NextDate: date_(d.NextDate, false, 'วันนัดหมาย'), Status: enum_(d.Status, APP.FU_STATUS, 'รอดำเนินการ')
      };
      let f;
      if (d.FollowUpId) {
        f = findBy_('FollowUps', 'FollowUpId', id_(d.FollowUpId));
        if (!f || f.StudentId !== st.StudentId) throw appErr_('ไม่พบเรื่องติดตาม', 'NOTFOUND');
        const logs = parseJson_(f.Logs, []);
        if (f.Status !== fields.Status) logs.push({ at: now_(), by: s.name, date: today_(), action: 'เปลี่ยนสถานะ', result: f.Status + ' เป็น ' + fields.Status, status: fields.Status });
        Object.assign(f, fields, { Logs: JSON.stringify(logs.slice(-200)), UpdatedAt: now_(), UpdatedBy: s.username });
        update_('FollowUps', f);
      } else {
        f = Object.assign({
          FollowUpId: newId_('FU'), StudentId: st.StudentId, VisitId: optId_(d.VisitId), AcademicYear: getSettings_().academicYear,
          Logs: JSON.stringify([{ at: now_(), by: s.name, date: today_(), action: 'เปิดเรื่องติดตามช่วยเหลือ', result: '', status: fields.Status }]),
          CreatedAt: now_(), UpdatedAt: now_(), CreatedBy: s.username, UpdatedBy: s.username
        }, fields);
        insert_('FollowUps', f);
      }
      syncStudentStatus_([st.StudentId], getSettings_());
      audit_(s, d.FollowUpId ? 'UPDATE' : 'CREATE', 'FollowUp', f.FollowUpId, fields.Status, 'success');
      const o = clean_(f); o.Logs = parseJson_(f.Logs, []);
      return o;
    });
  });
}
function apiAddFollowUpLog(token, followUpId, log) {
  return handle_(function () {
    const s = auth_(token, ['admin', 'teacher']);
    log = log || {};
    return withLock_(function () {
      const f = findBy_('FollowUps', 'FollowUpId', id_(followUpId));
      if (!f) throw appErr_('ไม่พบเรื่องติดตาม', 'NOTFOUND');
      studentFor_(s, f.StudentId, true);
      const status = enum_(log.status, APP.FU_STATUS, f.Status);
      const entry = { at: now_(), by: s.name, date: date_(log.date, true, 'วันที่ดำเนินการ'), action: str_(log.action, 1500, true, 'การดำเนินงาน'), result: str_(log.result, 1500), status: status, nextDate: date_(log.nextDate, false, 'วันนัดหมายครั้งถัดไป') };
      const logs = parseJson_(f.Logs, []);
      logs.push(entry);
      f.Logs = JSON.stringify(logs.slice(-200));
      f.Status = status;
      if (entry.nextDate) f.NextDate = entry.nextDate;
      f.UpdatedAt = now_(); f.UpdatedBy = s.username;
      update_('FollowUps', f);
      syncStudentStatus_([f.StudentId], getSettings_());
      audit_(s, 'LOG', 'FollowUp', f.FollowUpId, status, 'success');
      const o = clean_(f); o.Logs = logs;
      return o;
    });
  });
}

/* ============================== Reports ============================== */
function apiGetReportData(token, f) {
  return handle_(function () {
    const s = auth_(token);
    f = f || {};
    const settings = getSettings_();
    const year = String(f.academicYear || settings.academicYear);
    const from = f.from ? date_(f.from) : '', to = f.to ? date_(f.to) : '';
    const sem = f.semester ? String(f.semester) : '';
    const students = enrich_(studentsScoped_(s), Object.assign({}, settings, { academicYear: year }));
    const allowed = {};
    students.forEach(function (st) { allowed[st.StudentId] = true; });
    const visits = rows_('HomeVisits').filter(function (v) {
      if (v.Status === 'void' || !allowed[v.StudentId]) return false;
      if (year && String(v.AcademicYear) !== year) return false;
      if (sem && String(v.Semester) !== sem) return false;
      if (from && String(v.VisitDate) < from) return false;
      if (to && String(v.VisitDate) > to) return false;
      return true;
    }).map(function (v) { return visitOut_(v, true); });
    const followUps = followUpsScoped_(s).filter(function (x) { return !year || String(x.AcademicYear) === year || x.Status !== APP.FU_DONE; });
    audit_(s, 'REPORT', 'Report', '', 'ปี ' + year, 'success');
    return { settings: settings, academicYear: year, students: students, visits: visits, followUps: followUps, classrooms: classroomsAll_(), teachers: teachersLite_(), generatedAt: now_() };
  });
}

/* ============================== Users / Teachers / Classrooms ============================== */
function apiListUsers(token) {
  return handle_(function () {
    auth_(token, ['admin']);
    return rows_('Users').map(function (u) {
      return { UserId: u.UserId, Username: u.Username, DisplayName: u.DisplayName, Email: u.Email, Role: u.Role, TeacherId: u.TeacherId, ClassroomIds: u.ClassroomIds, Active: bool_(u.Active), LastLoginAt: u.LastLoginAt, CreatedAt: u.CreatedAt };
    });
  });
}
function apiSaveUser(token, d) {
  return handle_(function () {
    const s = auth_(token, ['admin']);
    if (!d || typeof d !== 'object') throw appErr_('ข้อมูลไม่ถูกต้อง');
    return withLock_(function () {
      const username = str_(d.Username, 50, true, 'ชื่อผู้ใช้');
      if (!/^[A-Za-z0-9._@-]{3,50}$/.test(username)) throw appErr_('ชื่อผู้ใช้ใช้ได้เฉพาะ a-z 0-9 . _ - @ ความยาว 3-50 ตัวอักษร');
      if (username.toLowerCase() === String(ADMIN_USER).toLowerCase()) throw appErr_('ไม่สามารถใช้ชื่อผู้ใช้นี้ได้');
      const email = str_(d.Email, 120).toLowerCase();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw appErr_('อีเมลไม่ถูกต้อง');
      const dup = rows_('Users').find(function (u) { return u.UserId !== d.UserId && (String(u.Username).toLowerCase() === username.toLowerCase() || (email && String(u.Email).toLowerCase() === email)); });
      if (dup) throw appErr_('ชื่อผู้ใช้หรืออีเมลนี้มีอยู่แล้ว', 'DUPLICATE');
      const cls = (Array.isArray(d.ClassroomIds) ? d.ClassroomIds : String(d.ClassroomIds || '').split(',')).map(function (x) { return String(x).trim(); }).filter(String).map(function (x) { return id_(x); });
      const fields = {
        Username: username, DisplayName: str_(d.DisplayName, 150, true, 'ชื่อที่แสดง'), Email: email,
        Role: enum_(d.Role, APP.ROLES, 'teacher'), TeacherId: optId_(d.TeacherId), ClassroomIds: cls.join(','),
        Active: d.Active === undefined ? true : !!d.Active
      };
      const pw = d.Password === undefined || d.Password === null ? '' : String(d.Password);
      if (pw && (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw))) throw appErr_('รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร และมีทั้งตัวอักษรและตัวเลข');
      let u;
      if (d.UserId) {
        u = findBy_('Users', 'UserId', id_(d.UserId));
        if (!u) throw appErr_('ไม่พบผู้ใช้งาน', 'NOTFOUND');
        Object.assign(u, fields, { UpdatedAt: now_(), UpdatedBy: s.username });
        if (pw) { u.Salt = Utilities.getUuid().replace(/-/g, ''); u.PasswordHash = hashPw_(pw, u.Salt); }
        update_('Users', u);
      } else {
        if (!pw && !email) throw appErr_('กรุณากำหนดรหัสผ่าน หรือระบุอีเมล Google สำหรับเข้าสู่ระบบ');
        const salt = Utilities.getUuid().replace(/-/g, '');
        u = Object.assign({ UserId: newId_('USR'), Salt: pw ? salt : '', PasswordHash: pw ? hashPw_(pw, salt) : '', LastLoginAt: '', CreatedAt: now_(), UpdatedAt: now_(), CreatedBy: s.username, UpdatedBy: s.username }, fields);
        insert_('Users', u);
      }
      CacheService.getScriptCache().remove('shc_u_' + u.UserId);
      audit_(s, d.UserId ? 'UPDATE' : 'CREATE', 'User', u.UserId, username + ' (' + fields.Role + ')' + (pw ? ' เปลี่ยนรหัสผ่าน' : ''), 'success');
      return u.UserId;
    });
  });
}
function apiSetUserActive(token, userId, active) {
  return handle_(function () {
    const s = auth_(token, ['admin']);
    return withLock_(function () {
      const u = findBy_('Users', 'UserId', id_(userId));
      if (!u) throw appErr_('ไม่พบผู้ใช้งาน', 'NOTFOUND');
      u.Active = !!active; u.UpdatedAt = now_(); u.UpdatedBy = s.username;
      update_('Users', u);
      CacheService.getScriptCache().remove('shc_u_' + u.UserId);
      audit_(s, active ? 'ACTIVATE' : 'SUSPEND', 'User', u.UserId, u.Username, 'success');
      return true;
    });
  });
}
function apiSaveTeacher(token, d) {
  return handle_(function () {
    const s = auth_(token, ['admin']);
    if (!d || typeof d !== 'object') throw appErr_('ข้อมูลไม่ถูกต้อง');
    return withLock_(function () {
      const fields = {
        Prefix: str_(d.Prefix, 30), FirstName: str_(d.FirstName, 100, true, 'ชื่อ'), LastName: str_(d.LastName, 100, true, 'นามสกุล'),
        Position: str_(d.Position, 100), Phone: str_(d.Phone, 30).replace(/[^0-9+\-, ]/g, ''), Email: str_(d.Email, 120).toLowerCase(),
        Active: d.Active === undefined ? true : !!d.Active
      };
      let t;
      if (d.TeacherId) {
        t = findBy_('Teachers', 'TeacherId', id_(d.TeacherId));
        if (!t) throw appErr_('ไม่พบข้อมูลครู', 'NOTFOUND');
        Object.assign(t, fields, { UpdatedAt: now_(), UpdatedBy: s.username });
        update_('Teachers', t);
      } else {
        const dup = rows_('Teachers').find(function (x) { return x.FirstName === fields.FirstName && x.LastName === fields.LastName; });
        if (dup) throw appErr_('มีข้อมูลครูชื่อนี้อยู่แล้ว', 'DUPLICATE');
        t = Object.assign({ TeacherId: newId_('TCH'), CreatedAt: now_(), UpdatedAt: now_(), CreatedBy: s.username, UpdatedBy: s.username }, fields);
        insert_('Teachers', t);
      }
      audit_(s, d.TeacherId ? 'UPDATE' : 'CREATE', 'Teacher', t.TeacherId, fields.FirstName + ' ' + fields.LastName, 'success');
      return t.TeacherId;
    });
  });
}
function apiSaveClassroom(token, d) {
  return handle_(function () {
    const s = auth_(token, ['admin']);
    if (!d || typeof d !== 'object') throw appErr_('ข้อมูลไม่ถูกต้อง');
    return withLock_(function () {
      const grade = str_(d.Grade, 30, true, 'ระดับชั้น');
      const room = str_(d.Room, 20);
      const year = str_(d.AcademicYear || getSettings_().academicYear, 4);
      const fields = {
        Level: str_(d.Level, 60, true, 'ระดับการศึกษา'), Grade: grade, Room: room,
        DisplayName: str_(d.DisplayName, 60) || (grade + (room ? '/' + room : '')), AcademicYear: year,
        HomeroomTeacherId: optId_(d.HomeroomTeacherId), Active: d.Active === undefined ? true : !!d.Active
      };
      const dup = rows_('Classrooms').find(function (c) { return c.ClassroomId !== d.ClassroomId && c.DisplayName === fields.DisplayName && String(c.AcademicYear) === year && bool_(c.Active); });
      if (dup && fields.Active) throw appErr_('มีห้องเรียน ' + fields.DisplayName + ' ในปีการศึกษานี้แล้ว', 'DUPLICATE');
      let c;
      if (d.ClassroomId) {
        c = findBy_('Classrooms', 'ClassroomId', id_(d.ClassroomId));
        if (!c) throw appErr_('ไม่พบห้องเรียน', 'NOTFOUND');
        Object.assign(c, fields, { UpdatedAt: now_(), UpdatedBy: s.username });
        update_('Classrooms', c);
      } else {
        c = Object.assign({ ClassroomId: newId_('CLS'), CreatedAt: now_(), UpdatedAt: now_(), CreatedBy: s.username, UpdatedBy: s.username }, fields);
        insert_('Classrooms', c);
      }
      audit_(s, d.ClassroomId ? 'UPDATE' : 'CREATE', 'Classroom', c.ClassroomId, fields.DisplayName, 'success');
      return c.ClassroomId;
    });
  });
}

/* ============================== Audit / Backup ============================== */
function audit_(s, action, entity, entityId, detail, result) {
  try {
    insert_('AuditLogs', {
      LogId: newId_('LOG'), Timestamp: now_(), Username: s ? str_(s.username, 120) : '', Role: s ? (s.role || '') : '',
      Action: action, Entity: entity || '', EntityId: entityId || '', Detail: str_(detail, 500), Result: result || 'success'
    });
  } catch (e) { console.error('audit failed: ' + e); }
}

function apiListAudit(token, f) {
  return handle_(function () {
    auth_(token, ['admin']);
    f = f || {};
    const page = int_(f.page, 1, 100000, 1), size = 50;
    const q = str_(f.q, 100).toLowerCase();
    const sh = sheet_('AuditLogs');
    const headers = headers_('AuditLogs');
    const last = sh.getLastRow();
    if (last < 2) return { rows: [], total: 0, page: 1, pages: 1 };
    let rows;
    if (q) {
      rows = sh.getRange(2, 1, last - 1, headers.length).getValues().reverse()
        .filter(function (r) { return r.join(' ').toLowerCase().indexOf(q) >= 0; });
    } else {
      const total = last - 1;
      const end = total - (page - 1) * size;
      const start = Math.max(1, end - size + 1);
      if (end < 1) return { rows: [], total: total, page: page, pages: Math.ceil(total / size) };
      rows = sh.getRange(start + 1, 1, end - start + 1, headers.length).getValues().reverse();
      return { rows: rows.map(function (r) { const o = {}; headers.forEach(function (h, i) { o[h] = cellOut_(r[i]); }); return o; }), total: total, page: page, pages: Math.ceil(total / size) };
    }
    const total = rows.length;
    const slice = rows.slice((page - 1) * size, page * size);
    return { rows: slice.map(function (r) { const o = {}; headers.forEach(function (h, i) { o[h] = cellOut_(r[i]); }); return o; }), total: total, page: page, pages: Math.max(1, Math.ceil(total / size)) };
  });
}

function apiBackup(token) {
  return handle_(function () {
    const s = auth_(token, ['admin']);
    const out = { app: APP.NAME, version: 1, createdAt: now_(), sheets: {} };
    Object.keys(SCHEMA).forEach(function (name) {
      if (name === 'AuditLogs') return;
      out.sheets[name] = rows_(name).map(clean_);
    });
    audit_(s, 'BACKUP', 'System', '', 'สำรองข้อมูล', 'success');
    return out;
  });
}

function apiRestore(token, data) {
  return handle_(function () {
    const s = auth_(token, ['admin']);
    if (!data || typeof data !== 'object' || data.app !== APP.NAME || !data.sheets || typeof data.sheets !== 'object') throw appErr_('ไฟล์สำรองข้อมูลไม่ถูกต้อง');
    return withLock_(function () {
      const summary = {};
      Object.keys(SCHEMA).forEach(function (name) {
        if (name === 'AuditLogs') return;
        const incoming = data.sheets[name];
        if (!Array.isArray(incoming)) return;
        const t = table_(name);
        const key = SCHEMA[name][0];
        const map = {};
        t.rows.forEach(function (r) { map[String(r[key])] = r; });
        const ins = [], upd = [];
        incoming.slice(0, 50000).forEach(function (r) {
          if (!r || typeof r !== 'object') return;
          const id = String(r[key] || '');
          if (!id || (key !== 'Key' && !/^[A-Za-z0-9_-]{1,64}$/.test(id))) return;
          const obj = {};
          SCHEMA[name].forEach(function (h) { obj[h] = r[h] === undefined ? '' : (typeof r[h] === 'string' ? str_(r[h], 49000) : r[h]); });
          if (map[id]) { obj._row = map[id]._row; upd.push(obj); } else ins.push(obj);
        });
        updateMany_(name, upd);
        insert_(name, ins);
        summary[name] = { updated: upd.length, inserted: ins.length };
      });
      CacheService.getScriptCache().remove('shc_settings');
      audit_(s, 'RESTORE', 'System', '', JSON.stringify(summary), 'success');
      return summary;
    });
  });
}