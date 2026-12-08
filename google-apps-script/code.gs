/**
 * AUTOSMART MEMBER HUB — code.gs
 * ---------------------------------------------------------------------------
 * File 2 dari 2 untuk integrasi Google Apps Script & Google Sheets.
 * Tugas file ini:
 *   - Menyediakan Web App API (doGet & doPost) berbasis JSON.
 *   - Autentikasi Admin & Member tertutup (salted SHA-256 + HMAC-SHA256 Token).
 *   - Kontrol akses berbasis peran (RBAC: admin vs member).
 *   - Operasi CRUD penuh untuk Member, Kategori, Library URL, Member Card,
 *     Log Aktivitas, dan Pengaturan Aplikasi langsung ke Google Sheets.
 *
 * Pastikan Anda telah menjalankan setupAutosmartDatabase() pada file setup.gs
 * terlebih dahulu sebelum melakukan Deploy -> New deployment -> Web app.
 */

var TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 hari

function doGet(e) {
  var action = e && e.parameter && e.parameter.action ? String(e.parameter.action) : '';
  if (action === 'public_branding') {
    return jsonResponse_(200, handlePublicBranding_());
  }
  return jsonResponse_(200, {
    ok: true,
    service: 'Autosmart Member Hub GAS API',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
  });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  var lockAcquired = false;
  try {
    var rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var req = JSON.parse(rawBody);
    var action = String(req.action || '').trim();
    var token = req.token ? String(req.token) : '';
    var payload = req.payload || {};

    if (!action) {
      return jsonError_(400, 'Action API wajib diisi.');
    }

    // Read-only actions tidak membutuhkan script lock berat kecuali perlu sinkronisasi
    var writeActions = [
      'bootstrap_admin',
      'login',
      'change_password',
      'member_update_profile',
      'admin_create_member',
      'admin_update_member',
      'admin_reset_password',
      'admin_delete_member',
      'admin_create_library',
      'admin_update_library',
      'admin_delete_library',
      'admin_create_category',
      'admin_update_category',
      'admin_delete_category',
      'admin_update_card',
      'admin_update_settings',
      'admin_update_portal_security',
    ];

    if (writeActions.indexOf(action) !== -1) {
      lock.waitLock(15000);
      lockAcquired = true;
    }

    var result = dispatchAction_(action, token, payload);
    return jsonResponse_(200, result);
  } catch (err) {
    var status = err && err.statusCode ? err.statusCode : 500;
    var message = err && err.message ? err.message : String(err);
    return jsonError_(status, message);
  } finally {
    if (lockAcquired) {
      lock.releaseLock();
    }
  }
}

function dispatchAction_(action, token, payload) {
  switch (action) {
    case 'test_connection':
      return handleTestConnection_();
    case 'public_branding':
      return handlePublicBranding_();
    case 'bootstrap_admin':
      return handleBootstrapAdmin_(payload);
    case 'login':
      return handleLogin_(payload);
    case 'me':
      return handleMe_(requireAuth_(token));
    case 'change_password':
      return handleChangePassword_(requireAuth_(token), payload);
    case 'upload_image':
      requireAuth_(token);
      return handleUploadImage_(payload);
    case 'member_dashboard':
      return handleMemberDashboard_(requireAuth_(token));
    case 'member_update_profile':
      return handleMemberUpdateProfile_(requireAuth_(token), payload);
    case 'member_card':
      return handleMemberCard_(requireAuth_(token));
    case 'admin_overview':
      return handleAdminOverview_(requireAdmin_(token));
    case 'admin_list_members':
      requireAdmin_(token);
      return { members: getAllMembersSafe_() };
    case 'admin_create_member':
      return handleAdminCreateMember_(requireAdmin_(token), payload);
    case 'admin_update_member':
      return handleAdminUpdateMember_(requireAdmin_(token), payload);
    case 'admin_reset_password':
      return handleAdminResetPassword_(requireAdmin_(token), payload);
    case 'admin_delete_member':
      return handleAdminDeleteMember_(requireAdmin_(token), payload);
    case 'admin_list_library':
      requireAdmin_(token);
      return {
        library: getAllLibrary_(),
        categories: getAllCategories_(),
      };
    case 'admin_create_library':
      return handleAdminCreateLibrary_(requireAdmin_(token), payload);
    case 'admin_update_library':
      return handleAdminUpdateLibrary_(requireAdmin_(token), payload);
    case 'admin_delete_library':
      return handleAdminDeleteLibrary_(requireAdmin_(token), payload);
    case 'admin_create_category':
      return handleAdminCreateCategory_(requireAdmin_(token), payload);
    case 'admin_update_category':
      return handleAdminUpdateCategory_(requireAdmin_(token), payload);
    case 'admin_delete_category':
      return handleAdminDeleteCategory_(requireAdmin_(token), payload);
    case 'admin_list_cards':
      requireAdmin_(token);
      return handleAdminListCards_();
    case 'admin_update_card':
      return handleAdminUpdateCard_(requireAdmin_(token), payload);
    case 'admin_list_activities':
      requireAdmin_(token);
      return { activities: getAllActivities_(200) };
    case 'admin_get_settings':
      requireAdmin_(token);
      return { settings: getSettings_() };
    case 'admin_update_settings':
      return handleAdminUpdateSettings_(requireAdmin_(token), payload);
    case 'portal_unlock':
      return handlePortalUnlock_(payload);
    case 'admin_get_portal_security':
      requireAdmin_(token);
      return { security: getPortalSecurityStatusInGas_() };
    case 'admin_update_portal_security':
      return handleAdminUpdatePortalSecurity_(requireAdmin_(token), payload);
    default:
      throw httpError_(404, 'Action API tidak dikenali: ' + action);
  }
}

// ===========================================================================
// RESPONSE & ERROR HELPERS
// ===========================================================================

function jsonResponse_(status, data) {
  return ContentService.createTextOutput(
    JSON.stringify({ ok: true, status: status, data: data })
  ).setMimeType(ContentService.MimeType.JSON);
}

function jsonError_(status, message) {
  return ContentService.createTextOutput(
    JSON.stringify({ ok: false, status: status, error: message })
  ).setMimeType(ContentService.MimeType.JSON);
}

function httpError_(statusCode, message) {
  var e = new Error(message);
  e.statusCode = statusCode;
  return e;
}

// ===========================================================================
// SPREADSHEET DATA LAYER
// ===========================================================================

function getSpreadsheet_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SPREADSHEET_ID');
  if (id) {
    try {
      return SpreadsheetApp.openById(id);
    } catch (err) {
      // Fallback ke active spreadsheet
    }
  }
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    props.setProperty('SPREADSHEET_ID', active.getId());
    return active;
  }
  throw httpError_(
    500,
    'Spreadsheet belum terhubung. Jalankan setupAutosmartDatabase() pada file setup.gs terlebih dahulu.'
  );
}

function getSheetObjects_(sheetName) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    throw httpError_(500, 'Sheet "' + sheetName + '" tidak ditemukan. Jalankan setupAutosmartDatabase() ulang.');
  }
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];

  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0].map(function (h) {
    return String(h || '').trim();
  });
  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var obj = { _rowIndex: r + 1 };
    var hasAny = false;
    for (var c = 0; c < headers.length; c++) {
      var key = headers[c];
      if (!key) continue;
      var val = normalizeCell_(row[c], key);
      if (val !== '' && val !== null && val !== undefined) hasAny = true;
      obj[key] = val;
    }
    if (hasAny) rows.push(obj);
  }
  return rows;
}

function normalizeCell_(val, key) {
  if (val instanceof Date) {
    if (key === 'joinDate' || key === 'expiryDate' || key === 'issueDate') {
      return Utilities.formatDate(val, Session.getScriptTimeZone() || 'UTC', 'yyyy-MM-dd');
    }
    return val.toISOString();
  }
  return val;
}

function appendSheetObject_(sheetName, obj) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(sheetName);
  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  var row = headers.map(function (h) {
    return obj[h] !== undefined && obj[h] !== null ? obj[h] : '';
  });
  sheet.appendRow(row);
}

function updateSheetRowByKey_(sheetName, keyCol, keyVal, updates) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(sheetName);
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2) return false;

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  var keyIdx = headers.indexOf(keyCol);
  if (keyIdx === -1) return false;

  var colValues = sheet.getRange(2, keyIdx + 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < colValues.length; i++) {
    if (String(colValues[i][0]) === String(keyVal)) {
      var rowNum = i + 2;
      var existingRow = sheet.getRange(rowNum, 1, 1, lastCol).getValues()[0];
      for (var c = 0; c < headers.length; c++) {
        var h = headers[c];
        if (Object.prototype.hasOwnProperty.call(updates, h) && updates[h] !== undefined) {
          existingRow[c] = updates[h];
        }
      }
      sheet.getRange(rowNum, 1, 1, lastCol).setValues([existingRow]);
      return true;
    }
  }
  return false;
}

function deleteSheetRowsByKey_(sheetName, keyCol, keyVal) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(sheetName);
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2) return 0;

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  var keyIdx = headers.indexOf(keyCol);
  if (keyIdx === -1) return 0;

  var colValues = sheet.getRange(2, keyIdx + 1, lastRow - 1, 1).getValues();
  var deleted = 0;
  for (var i = colValues.length - 1; i >= 0; i--) {
    if (String(colValues[i][0]) === String(keyVal)) {
      sheet.deleteRow(i + 2);
      deleted++;
    }
  }
  return deleted;
}

function toBool_(v) {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  var s = String(v || '').trim().toLowerCase();
  return s === 'true' || s === '1' || s === 'yes';
}

function toNum_(v, fallback) {
  var n = Number(v);
  return isNaN(n) ? fallback : n;
}

function toStr_(v) {
  return v === null || v === undefined ? '' : String(v);
}

// ===========================================================================
// SECURITY: HASHING, HMAC TOKENS & URL VALIDATION
// ===========================================================================

function getSessionSecret_() {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('SESSION_HMAC_SECRET');
  if (!secret) {
    secret = Utilities.getUuid() + '-' + Utilities.getUuid();
    props.setProperty('SESSION_HMAC_SECRET', secret);
  }
  return secret;
}

function sha256Hex_(input) {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, input, Utilities.Charset.UTF_8);
  return bytesToHex_(digest);
}

function bytesToHex_(bytes) {
  var hex = [];
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i] < 0 ? bytes[i] + 256 : bytes[i];
    var h = b.toString(16);
    hex.push(h.length === 1 ? '0' + h : h);
  }
  return hex.join('');
}

function hashPassword_(password) {
  var salt = Utilities.getUuid().replace(/-/g, '');
  var current = salt + ':' + password;
  for (var i = 0; i < 600; i++) {
    current = sha256Hex_(salt + ':' + current + ':' + password);
  }
  return 'sha256$' + salt + '$' + current;
}

function verifyPassword_(password, storedHash) {
  if (!storedHash || storedHash.indexOf('sha256$') !== 0) return false;
  var parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  var salt = parts[1];
  var expected = parts[2];
  var current = salt + ':' + password;
  for (var i = 0; i < 600; i++) {
    current = sha256Hex_(salt + ':' + current + ':' + password);
  }
  return constantTimeEqual_(current, expected);
}

function constantTimeEqual_(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function signSessionToken_(uid, role) {
  var now = Date.now();
  var payload = {
    uid: uid,
    role: role,
    iat: now,
    exp: now + TOKEN_TTL_MS,
  };
  var payloadB64 = Utilities.base64EncodeWebSafe(JSON.stringify(payload));
  var sigBytes = Utilities.computeHmacSha256Signature(payloadB64, getSessionSecret_());
  var sigB64 = Utilities.base64EncodeWebSafe(sigBytes);
  return payloadB64 + '.' + sigB64;
}

function verifySessionToken_(token) {
  if (!token || typeof token !== 'string') return null;
  var parts = token.split('.');
  if (parts.length !== 2) return null;
  var payloadB64 = parts[0];
  var sigB64 = parts[1];
  var expectedSigBytes = Utilities.computeHmacSha256Signature(payloadB64, getSessionSecret_());
  var expectedSigB64 = Utilities.base64EncodeWebSafe(expectedSigBytes);
  if (!constantTimeEqual_(sigB64, expectedSigB64)) return null;

  try {
    var decoded = Utilities.newBlob(Utilities.base64DecodeWebSafe(payloadB64)).getDataAsString('UTF-8');
    var parsed = JSON.parse(decoded);
    if (parsed && parsed.purpose && parsed.purpose !== 'session') return null;
    if (!parsed || !parsed.uid || !parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch (err) {
    return null;
  }
}

function signPortalGateTokenInGas_() {
  var now = Date.now();
  var payload = {
    purpose: 'portal-gate',
    iat: now,
    exp: now + 1000 * 60 * 60,
  };
  var payloadB64 = Utilities.base64EncodeWebSafe(JSON.stringify(payload));
  var sigBytes = Utilities.computeHmacSha256Signature(payloadB64, getSessionSecret_());
  var sigB64 = Utilities.base64EncodeWebSafe(sigBytes);
  return payloadB64 + '.' + sigB64;
}

function verifyPortalGateTokenInGas_(token) {
  if (!token || typeof token !== 'string') return false;
  var parts = token.split('.');
  if (parts.length !== 2) return false;
  var payloadB64 = parts[0];
  var sigB64 = parts[1];
  var expectedSigBytes = Utilities.computeHmacSha256Signature(payloadB64, getSessionSecret_());
  var expectedSigB64 = Utilities.base64EncodeWebSafe(expectedSigBytes);
  if (!constantTimeEqual_(sigB64, expectedSigB64)) return false;
  try {
    var decoded = Utilities.newBlob(Utilities.base64DecodeWebSafe(payloadB64)).getDataAsString('UTF-8');
    var parsed = JSON.parse(decoded);
    return Boolean(parsed && parsed.purpose === 'portal-gate' && parsed.exp && parsed.exp >= Date.now());
  } catch (err) {
    return false;
  }
}

function getPortalSecurityConfigInGas_() {
  var props = PropertiesService.getScriptProperties();
  var passHash = toStr_(props.getProperty('ADMIN_PORTAL_PASSCODE_HASH')).trim();
  var pinHash = toStr_(props.getProperty('ADMIN_PORTAL_PIN_HASH')).trim();
  var passPlain = toStr_(props.getProperty('ADMIN_PORTAL_PASSCODE')).trim();
  var pinPlain = toStr_(props.getProperty('ADMIN_PORTAL_PIN')).trim();
  var hasPasscode = Boolean(passHash || passPlain);
  var hasPin = Boolean(pinHash || pinPlain);
  var lockFlag = props.getProperty('ADMIN_PORTAL_LOCK_ENABLED');
  var enabled = lockFlag === null ? (hasPasscode || hasPin) : lockFlag === '1';
  var active = enabled && (hasPasscode || hasPin);
  return {
    enabled: enabled,
    active: active,
    hasPasscode: hasPasscode,
    hasPin: hasPin,
    passcodeRequired: active && hasPasscode,
    pinRequired: active && hasPin,
    passHash: passHash,
    pinHash: pinHash,
    passPlain: passPlain,
    pinPlain: pinPlain,
  };
}

function getPortalSecurityStatusInGas_() {
  var cfg = getPortalSecurityConfigInGas_();
  return {
    enabled: cfg.enabled,
    hasPasscode: cfg.hasPasscode,
    hasPin: cfg.hasPin,
    managedByEnv: false,
    passcodeLockedByEnv: false,
    pinLockedByEnv: false,
  };
}

function assertSafeHttpUrl_(rawUrl, allowRelativeOrDataImage) {
  var url = toStr_(rawUrl).trim();
  if (!url) return '';
  if (allowRelativeOrDataImage) {
    if (url.indexOf('/') === 0) return url;
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(url)) {
      if (url.length > 45000) {
        throw httpError_(400, 'Ukuran gambar terlalu besar untuk sel Google Sheets (maks. ~32 KB setelah kompresi).');
      }
      return url;
    }
  }
  if (!/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(url)) {
    throw httpError_(400, 'URL tidak valid. Gunakan protokol http:// atau https://.');
  }
  return url;
}

function requireAuth_(token) {
  var verified = verifySessionToken_(token);
  if (!verified) {
    throw httpError_(401, 'Sesi berakhir atau tidak valid. Silakan login kembali.');
  }
  var user = findUserByUid_(verified.uid);
  if (!user) {
    throw httpError_(401, 'Akun pengguna tidak ditemukan.');
  }
  if (user.role === 'member' && user.status !== 'Active') {
    throw httpError_(403, 'Status keanggotaan Anda saat ini ' + user.status + '. Hubungi Admin Autosmart.');
  }
  return user;
}

function requireAdmin_(token) {
  var user = requireAuth_(token);
  if (user.role !== 'admin') {
    throw httpError_(403, 'Akses ditolak. Fitur ini khusus Admin Autosmart.');
  }
  return user;
}

// ===========================================================================
// DOMAIN MAPPER & QUERY HELPERS
// ===========================================================================

function mapUserRow_(row, includeHash) {
  var user = {
    uid: toStr_(row.uid),
    memberId: toStr_(row.memberId),
    username: toStr_(row.username),
    fullName: toStr_(row.fullName),
    email: toStr_(row.email),
    phone: toStr_(row.phone),
    photoURL: toStr_(row.photoURL),
    role: toStr_(row.role) === 'admin' ? 'admin' : 'member',
    memberCategory: toStr_(row.memberCategory) || 'Regular Member',
    joinDate: toStr_(row.joinDate),
    expiryDate: toStr_(row.expiryDate),
    status: toStr_(row.status) || 'Active',
    createdAt: toStr_(row.createdAt),
    updatedAt: toStr_(row.updatedAt),
  };
  if (includeHash) {
    user.passwordHash = toStr_(row.passwordHash);
  }
  return user;
}

function getAllUsersRaw_() {
  return getSheetObjects_('users').map(function (r) {
    return mapUserRow_(r, true);
  });
}

function getAllMembersSafe_() {
  return getAllUsersRaw_()
    .filter(function (u) {
      return u.role === 'member';
    })
    .map(function (u) {
      delete u.passwordHash;
      return u;
    })
    .sort(function (a, b) {
      return b.createdAt.localeCompare(a.createdAt);
    });
}

function findUserByUid_(uid) {
  var rows = getAllUsersRaw_();
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].uid === uid) return rows[i];
  }
  return null;
}

function getAllCategories_() {
  return getSheetObjects_('categories')
    .map(function (r) {
      return {
        id: toStr_(r.id),
        categoryName: toStr_(r.categoryName),
        description: toStr_(r.description),
        icon: toStr_(r.icon) || 'FolderOpen',
        sortOrder: toNum_(r.sortOrder, 1),
        isActive: toBool_(r.isActive),
      };
    })
    .sort(function (a, b) {
      return a.sortOrder - b.sortOrder;
    });
}

function getAllLibrary_() {
  return getSheetObjects_('library')
    .map(function (r) {
      return {
        id: toStr_(r.id),
        title: toStr_(r.title),
        categoryId: toStr_(r.categoryId),
        url: toStr_(r.url),
        shortDescription: toStr_(r.shortDescription),
        fullDescription: toStr_(r.fullDescription),
        thumbnailURL: toStr_(r.thumbnailURL),
        icon: toStr_(r.icon) || 'Globe',
        badge: toStr_(r.badge),
        isPublished: toBool_(r.isPublished),
        isFeatured: toBool_(r.isFeatured),
        sortOrder: toNum_(r.sortOrder, 1),
        createdAt: toStr_(r.createdAt),
        updatedAt: toStr_(r.updatedAt),
      };
    })
    .sort(function (a, b) {
      return a.sortOrder - b.sortOrder;
    });
}

function getAllCards_() {
  return getSheetObjects_('member_cards').map(function (r) {
    return {
      id: toStr_(r.id),
      userId: toStr_(r.userId),
      memberId: toStr_(r.memberId),
      templateId: toStr_(r.templateId) || 'classic-sky',
      showPhoto: toBool_(r.showPhoto),
      showQR: toBool_(r.showQR),
      cardStatus: toStr_(r.cardStatus) || 'Active',
      issueDate: toStr_(r.issueDate),
      expiryDate: toStr_(r.expiryDate),
      customNote: toStr_(r.customNote),
      updatedAt: toStr_(r.updatedAt),
    };
  });
}

function getAllActivities_(limit) {
  var logs = getSheetObjects_('activity_logs')
    .map(function (r) {
      return {
        id: toStr_(r.id),
        userId: toStr_(r.userId),
        userName: toStr_(r.userName),
        role: toStr_(r.role) === 'admin' ? 'admin' : 'member',
        activityType: toStr_(r.activityType),
        description: toStr_(r.description),
        timestamp: toStr_(r.timestamp),
      };
    })
    .sort(function (a, b) {
      return b.timestamp.localeCompare(a.timestamp);
    });
  return limit ? logs.slice(0, limit) : logs;
}

function getSettings_() {
  var rows = getSheetObjects_('settings');
  if (rows.length === 0) {
    return {
      id: 'global',
      appName: 'AUTOSMART MEMBER HUB',
      subtitle: 'Digital Membership Portal',
      portalDescription:
        'Portal digital terpadu anggota Autosmart Education Service untuk mengakses perpustakaan sumber belajar, platform unggulan, dan kartu identitas anggota resmi.',
      brandName: 'AUTOSMART EDUCATION SERVICE',
      registrationNote: 'Reg. DEPDIKNAS NO. : 421.9/06/3503/420.304/2004',
      logoURL: '/assets/aistudio/Logo_Autosmart_468a5895.jpg',
      primaryColor: '#5DB9EA',
      accentColor: '#ED1F25',
      defaultCardTemplate: 'classic-sky',
      defaultShowQR: true,
      defaultShowPhoto: true,
      defaultExpiryMonths: 12,
      updatedAt: new Date().toISOString(),
    };
  }
  var r = rows[0];
  return {
    id: toStr_(r.id) || 'global',
    appName: toStr_(r.appName) || 'AUTOSMART MEMBER HUB',
    subtitle: toStr_(r.subtitle) || 'Digital Membership Portal',
    portalDescription: toStr_(r.portalDescription),
    brandName: toStr_(r.brandName) || 'AUTOSMART EDUCATION SERVICE',
    registrationNote: toStr_(r.registrationNote),
    logoURL: toStr_(r.logoURL) || '/assets/aistudio/Logo_Autosmart_468a5895.jpg',
    primaryColor: toStr_(r.primaryColor) || '#5DB9EA',
    accentColor: toStr_(r.accentColor) || '#ED1F25',
    defaultCardTemplate: toStr_(r.defaultCardTemplate) || 'classic-sky',
    defaultShowQR: toBool_(r.defaultShowQR),
    defaultShowPhoto: toBool_(r.defaultShowPhoto),
    defaultExpiryMonths: toNum_(r.defaultExpiryMonths, 12),
    updatedAt: toStr_(r.updatedAt) || new Date().toISOString(),
  };
}

function recordActivity_(user, activityType, description) {
  appendSheetObject_('activity_logs', {
    id: 'act-' + Utilities.getUuid().slice(0, 8),
    userId: user.uid,
    userName: user.fullName,
    role: user.role,
    activityType: activityType,
    description: description,
    timestamp: new Date().toISOString(),
  });
}

function ensureCardForUser_(user, settings) {
  var cards = getAllCards_();
  for (var i = 0; i < cards.length; i++) {
    if (cards[i].userId === user.uid) return cards[i];
  }
  var now = new Date().toISOString();
  var card = {
    id: 'card-' + Utilities.getUuid().slice(0, 8),
    userId: user.uid,
    memberId: user.memberId,
    templateId: settings.defaultCardTemplate || 'classic-sky',
    showPhoto: settings.defaultShowPhoto,
    showQR: settings.defaultShowQR,
    cardStatus: user.status,
    issueDate: user.joinDate || now.slice(0, 10),
    expiryDate: user.expiryDate || now.slice(0, 10),
    customNote: 'Kartu keanggotaan digital resmi Autosmart Education Service.',
    updatedAt: now,
  };
  appendSheetObject_('member_cards', card);
  return card;
}

// ===========================================================================
// ACTION HANDLERS
// ===========================================================================

function handleTestConnection_() {
  var ss = getSpreadsheet_();
  var sheets = ss.getSheets().map(function (s) {
    return { name: s.getName(), rows: Math.max(0, s.getLastRow() - 1) };
  });
  return {
    connected: true,
    spreadsheetId: ss.getId(),
    spreadsheetName: ss.getName(),
    sheets: sheets,
    timestamp: new Date().toISOString(),
  };
}

function handlePublicBranding_() {
  var users = getAllUsersRaw_();
  var hasAdmin = users.some(function (u) {
    return u.role === 'admin';
  });
  var passcodeRequired = Boolean(PropertiesService.getScriptProperties().getProperty('ADMIN_SETUP_PASSCODE'));
  var portalSec = getPortalSecurityConfigInGas_();
  return {
    settings: getSettings_(),
    needsAdminSetup: !hasAdmin,
    passcodeRequired: passcodeRequired,
    adminPortalPasscodeRequired: portalSec.passcodeRequired,
    adminPortalPinRequired: portalSec.pinRequired,
    canClaimPortalPasscode: false,
    portalSecurityConfiguredInGas: portalSec.active,
  };
}

function handlePortalUnlock_(payload) {
  var cfg = getPortalSecurityConfigInGas_();
  if (!cfg.active) {
    return {
      unlocked: true,
      portalToken: signPortalGateTokenInGas_(),
    };
  }
  var passcode = toStr_(payload.passcode).trim();
  var pin = toStr_(payload.pin).trim();

  if (cfg.passcodeRequired) {
    var passOk = cfg.passHash
      ? verifyPassword_(passcode, cfg.passHash)
      : constantTimeEqual_(passcode, cfg.passPlain);
    if (!passOk) {
      throw httpError_(401, 'Password MFA atau Kode PIN keamanan Portal Admin salah.');
    }
  }
  if (cfg.pinRequired) {
    var pinOk = cfg.pinHash
      ? verifyPassword_(pin, cfg.pinHash)
      : constantTimeEqual_(pin, cfg.pinPlain);
    if (!pinOk) {
      throw httpError_(401, 'Password MFA atau Kode PIN keamanan Portal Admin salah.');
    }
  }
  return {
    unlocked: true,
    portalToken: signPortalGateTokenInGas_(),
  };
}

function handleAdminUpdatePortalSecurity_(admin, payload) {
  var props = PropertiesService.getScriptProperties();
  var cfg = getPortalSecurityConfigInGas_();
  var enabled = payload.enabled !== undefined ? Boolean(payload.enabled) : cfg.enabled;
  var newPasscode = payload.passcode !== undefined ? toStr_(payload.passcode).trim() : '';
  var newPin = payload.pin !== undefined ? toStr_(payload.pin).trim() : '';

  if (newPasscode && newPasscode.length < 4) {
    throw httpError_(400, 'Password MFA Portal Admin minimal 4 karakter.');
  }
  if (newPin && !/^\d{6}$/.test(newPin)) {
    throw httpError_(400, 'Kode PIN keamanan harus terdiri dari 6 digit angka.');
  }
  if (enabled && !newPasscode && !cfg.hasPasscode && !newPin && !cfg.hasPin) {
    throw httpError_(400, 'Atur minimal Password MFA atau Kode PIN 6 digit sebelum mengaktifkan kunci.');
  }

  if (newPasscode) {
    props.setProperty('ADMIN_PORTAL_PASSCODE_HASH', hashPassword_(newPasscode));
  }
  if (newPin) {
    props.setProperty('ADMIN_PORTAL_PIN_HASH', hashPassword_(newPin));
  }
  props.setProperty('ADMIN_PORTAL_LOCK_ENABLED', enabled ? '1' : '0');

  recordActivity_(admin, 'PORTAL_SECURITY', 'Memperbarui konfigurasi Kunci Keamanan Ganda (MFA & PIN) Portal Admin.');
  return { security: getPortalSecurityStatusInGas_() };
}

function handleBootstrapAdmin_(payload) {
  var users = getAllUsersRaw_();
  if (
    users.some(function (u) {
      return u.role === 'admin';
    })
  ) {
    throw httpError_(409, 'Akun Admin sudah terdaftar. Gunakan form login.');
  }

  var requiredPasscode = PropertiesService.getScriptProperties().getProperty('ADMIN_SETUP_PASSCODE');
  if (requiredPasscode && toStr_(payload.passcode).trim() !== requiredPasscode.trim()) {
    throw httpError_(403, 'Kode otorisasi setup Admin tidak sesuai.');
  }

  var fullName = toStr_(payload.fullName).trim();
  var username = toStr_(payload.username).trim();
  var password = toStr_(payload.password);
  var email = toStr_(payload.email).trim();

  if (!fullName || !username || password.length < 6) {
    throw httpError_(400, 'Nama lengkap, username, dan password (minimal 6 karakter) wajib diisi.');
  }

  var now = new Date().toISOString();
  var today = now.slice(0, 10);
  var uid = 'admin-' + Utilities.getUuid().slice(0, 8);
  var adminRow = {
    uid: uid,
    memberId: 'ADMIN-0001',
    username: username.toLowerCase(),
    fullName: fullName,
    email: email,
    phone: '',
    photoURL: '',
    role: 'admin',
    passwordHash: hashPassword_(password),
    memberCategory: 'Administrator',
    joinDate: today,
    expiryDate: '2099-12-31',
    status: 'Active',
    createdAt: now,
    updatedAt: now,
  };
  appendSheetObject_('users', adminRow);
  delete adminRow.passwordHash;
  recordActivity_(adminRow, 'ADMIN_BOOTSTRAP', 'Membuat akun Administrator pertama pada sistem Google Sheets.');
  return {
    token: signSessionToken_(adminRow.uid, adminRow.role),
    user: adminRow,
  };
}

function handleLogin_(payload) {
  var identifier = toStr_(payload.identifier).trim().toLowerCase();
  var password = toStr_(payload.password);
  var portal = toStr_(payload.portal) === 'admin' ? 'admin' : 'member';
  if (!identifier || !password) {
    throw httpError_(400, 'ID Member / Username dan password wajib diisi.');
  }

  var portalSec = getPortalSecurityConfigInGas_();
  if (portal === 'admin' && portalSec.active) {
    var portalToken = toStr_(payload.portalToken).trim();
    if (!verifyPortalGateTokenInGas_(portalToken)) {
      throw httpError_(403, 'Verifikasi Password MFA dan Kode PIN Portal Admin terlebih dahulu.');
    }
  }

  var users = getAllUsersRaw_();
  var matched = null;
  for (var i = 0; i < users.length; i++) {
    var u = users[i];
    if (
      u.memberId.toLowerCase() === identifier ||
      u.username.toLowerCase() === identifier ||
      (u.email && u.email.toLowerCase() === identifier)
    ) {
      matched = u;
      break;
    }
  }

  if (!matched || !verifyPassword_(password, matched.passwordHash)) {
    throw httpError_(401, 'ID Member / Username atau password salah.');
  }
  if (portal === 'admin' && matched.role !== 'admin') {
    throw httpError_(403, 'Akses ditolak: Portal ini khusus Administrator Autosmart. Gunakan portal login Member.');
  }
  if (portal !== 'admin' && matched.role === 'admin') {
    throw httpError_(403, 'Akun Administrator hanya dapat masuk melalui Portal Admin yang terproteksi MFA & PIN.');
  }
  if (matched.role === 'member' && matched.status !== 'Active') {
    throw httpError_(403, 'Akun Anda berstatus ' + matched.status + '. Silakan hubungi Admin Autosmart.');
  }

  delete matched.passwordHash;
  recordActivity_(matched, 'LOGIN', 'Berhasil masuk ke portal Autosmart Member Hub.');
  return {
    token: signSessionToken_(matched.uid, matched.role),
    user: matched,
  };
}

function handleMe_(user) {
  var safeUser = Object.assign({}, user);
  delete safeUser.passwordHash;
  return { user: safeUser, settings: getSettings_() };
}

function handleChangePassword_(user, payload) {
  var currentPassword = toStr_(payload.currentPassword);
  var newPassword = toStr_(payload.newPassword);
  if (!verifyPassword_(currentPassword, user.passwordHash)) {
    throw httpError_(400, 'Password saat ini tidak sesuai.');
  }
  if (newPassword.length < 6) {
    throw httpError_(400, 'Password baru minimal 6 karakter.');
  }
  var now = new Date().toISOString();
  updateSheetRowByKey_('users', 'uid', user.uid, {
    passwordHash: hashPassword_(newPassword),
    updatedAt: now,
  });
  recordActivity_(user, 'CHANGE_PASSWORD', 'Memperbarui password akun pribadi.');
  return { success: true };
}

function handleUploadImage_(payload) {
  var dataUrl = assertSafeHttpUrl_(payload.dataUrl, true);
  if (!dataUrl) {
    throw httpError_(400, 'Gambar tidak valid.');
  }
  return { url: dataUrl };
}

function handleMemberDashboard_(user) {
  var safeUser = Object.assign({}, user);
  delete safeUser.passwordHash;
  var settings = getSettings_();
  var categories = getAllCategories_().filter(function (c) {
    return c.isActive;
  });
  var library = getAllLibrary_().filter(function (l) {
    return l.isPublished;
  });
  var card = ensureCardForUser_(safeUser, settings);
  var activities = getAllActivities_(100).filter(function (a) {
    return a.userId === safeUser.uid;
  }).slice(0, 12);

  return {
    user: safeUser,
    categories: categories,
    library: library,
    card: card,
    settings: settings,
    activities: activities,
  };
}

function handleMemberUpdateProfile_(user, payload) {
  var phone = toStr_(payload.phone).trim();
  var email = toStr_(payload.email).trim();
  var photoURL = assertSafeHttpUrl_(payload.photoURL, true);
  var now = new Date().toISOString();

  updateSheetRowByKey_('users', 'uid', user.uid, {
    phone: phone,
    email: email,
    photoURL: photoURL,
    updatedAt: now,
  });

  var updated = findUserByUid_(user.uid);
  delete updated.passwordHash;
  recordActivity_(updated, 'UPDATE_PROFILE', 'Memperbarui informasi kontak atau foto profil.');
  return { user: updated };
}

function handleMemberCard_(user) {
  var safeUser = Object.assign({}, user);
  delete safeUser.passwordHash;
  var settings = getSettings_();
  var card = ensureCardForUser_(safeUser, settings);
  return { user: safeUser, card: card, settings: settings };
}

function handleAdminOverview_(admin) {
  var members = getAllMembersSafe_();
  var library = getAllLibrary_();
  var activities = getAllActivities_(200);

  var activeMembers = 0;
  var inactiveMembers = 0;
  var suspendedMembers = 0;
  for (var i = 0; i < members.length; i++) {
    if (members[i].status === 'Active') activeMembers++;
    else if (members[i].status === 'Inactive') inactiveMembers++;
    else if (members[i].status === 'Suspended') suspendedMembers++;
  }

  var publishedLibrary = 0;
  var featuredLibrary = 0;
  for (var j = 0; j < library.length; j++) {
    if (library[j].isPublished) publishedLibrary++;
    if (library[j].isFeatured) featuredLibrary++;
  }

  return {
    stats: {
      totalMembers: members.length,
      activeMembers: activeMembers,
      inactiveMembers: inactiveMembers,
      suspendedMembers: suspendedMembers,
      totalLibrary: library.length,
      publishedLibrary: publishedLibrary,
      featuredLibrary: featuredLibrary,
      recentActivitiesCount: activities.length,
      memberGrowth: buildMonthlyGrowth_(members),
      loginActivity: buildDailyLogins_(activities),
      libraryGrowth: buildMonthlyGrowth_(library),
    },
    recentMembers: members.slice(0, 5),
    recentLibrary: library.slice(0, 5),
    recentActivities: activities.slice(0, 8),
  };
}

function buildMonthlyGrowth_(records) {
  var monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var now = new Date();
  var buckets = [];
  for (var i = 5; i >= 0; i--) {
    var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    var ym = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2);
    buckets.push({ ym: ym, month: monthNames[d.getMonth()], count: 0 });
  }
  for (var r = 0; r < records.length; r++) {
    var created = toStr_(records[r].createdAt).slice(0, 7);
    for (var b = 0; b < buckets.length; b++) {
      if (buckets[b].ym === created) buckets[b].count++;
    }
  }
  return buckets.map(function (b) {
    return { month: b.month, count: b.count };
  });
}

function buildDailyLogins_(activities) {
  var dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  var now = new Date();
  var buckets = [];
  for (var i = 6; i >= 0; i--) {
    var d = new Date(now.getTime() - i * 86400000);
    var ymd = d.toISOString().slice(0, 10);
    buckets.push({ ymd: ymd, day: dayNames[d.getDay()], count: 0 });
  }
  for (var a = 0; a < activities.length; a++) {
    if (activities[a].activityType !== 'LOGIN') continue;
    var ts = toStr_(activities[a].timestamp).slice(0, 10);
    for (var b = 0; b < buckets.length; b++) {
      if (buckets[b].ymd === ts) buckets[b].count++;
    }
  }
  return buckets.map(function (b) {
    return { day: b.day, count: b.count };
  });
}

function handleAdminCreateMember_(admin, payload) {
  var fullName = toStr_(payload.fullName).trim();
  var memberId = toStr_(payload.memberId).trim();
  var username = toStr_(payload.username).trim();
  var initialPassword = toStr_(payload.initialPassword);

  if (!fullName || !memberId || !username || initialPassword.length < 6) {
    throw httpError_(400, 'Nama lengkap, ID Member, Username, dan Password awal (min. 6 karakter) wajib diisi.');
  }

  var existing = getAllUsersRaw_();
  for (var i = 0; i < existing.length; i++) {
    if (existing[i].memberId.toLowerCase() === memberId.toLowerCase()) {
      throw httpError_(409, 'ID Member sudah digunakan.');
    }
    if (existing[i].username.toLowerCase() === username.toLowerCase()) {
      throw httpError_(409, 'Username sudah digunakan.');
    }
  }

  var now = new Date().toISOString();
  var uid = 'usr-' + Utilities.getUuid().slice(0, 8);
  var status = toStr_(payload.status) || 'Active';
  var joinDate = toStr_(payload.joinDate) || now.slice(0, 10);
  var expiryDate = toStr_(payload.expiryDate) || now.slice(0, 10);
  var photoURL = assertSafeHttpUrl_(payload.photoURL, true);

  var userRow = {
    uid: uid,
    memberId: memberId,
    username: username,
    fullName: fullName,
    email: toStr_(payload.email).trim(),
    phone: toStr_(payload.phone).trim(),
    photoURL: photoURL,
    role: toStr_(payload.role) === 'admin' ? 'admin' : 'member',
    passwordHash: hashPassword_(initialPassword),
    memberCategory: toStr_(payload.memberCategory) || 'Regular Member',
    joinDate: joinDate,
    expiryDate: expiryDate,
    status: status,
    createdAt: now,
    updatedAt: now,
  };
  appendSheetObject_('users', userRow);
  delete userRow.passwordHash;
  ensureCardForUser_(userRow, getSettings_());
  recordActivity_(admin, 'CREATE_MEMBER', 'Mendaftarkan member baru: ' + fullName + ' (' + memberId + ').');
  return { member: userRow };
}

function handleAdminUpdateMember_(admin, payload) {
  var uid = toStr_(payload.uid);
  var existing = findUserByUid_(uid);
  if (!existing) throw httpError_(404, 'Member tidak ditemukan.');

  var now = new Date().toISOString();
  var updates = {
    fullName: payload.fullName !== undefined ? toStr_(payload.fullName).trim() : existing.fullName,
    memberId: payload.memberId !== undefined ? toStr_(payload.memberId).trim() : existing.memberId,
    username: payload.username !== undefined ? toStr_(payload.username).trim() : existing.username,
    email: payload.email !== undefined ? toStr_(payload.email).trim() : existing.email,
    phone: payload.phone !== undefined ? toStr_(payload.phone).trim() : existing.phone,
    photoURL: payload.photoURL !== undefined ? assertSafeHttpUrl_(payload.photoURL, true) : existing.photoURL,
    memberCategory: payload.memberCategory !== undefined ? toStr_(payload.memberCategory) : existing.memberCategory,
    joinDate: payload.joinDate !== undefined ? toStr_(payload.joinDate) : existing.joinDate,
    expiryDate: payload.expiryDate !== undefined ? toStr_(payload.expiryDate) : existing.expiryDate,
    status: payload.status !== undefined ? toStr_(payload.status) : existing.status,
    updatedAt: now,
  };

  updateSheetRowByKey_('users', 'uid', uid, updates);
  updateSheetRowByKey_('member_cards', 'userId', uid, {
    memberId: updates.memberId,
    cardStatus: updates.status,
    issueDate: updates.joinDate,
    expiryDate: updates.expiryDate,
    updatedAt: now,
  });

  var fresh = findUserByUid_(uid);
  delete fresh.passwordHash;
  recordActivity_(admin, 'UPDATE_MEMBER', 'Memperbarui data member: ' + fresh.fullName + ' (' + fresh.memberId + ').');
  return { member: fresh };
}

function handleAdminResetPassword_(admin, payload) {
  var uid = toStr_(payload.uid);
  var newPassword = toStr_(payload.newPassword);
  var target = findUserByUid_(uid);
  if (!target) throw httpError_(404, 'Member tidak ditemukan.');
  if (newPassword.length < 6) throw httpError_(400, 'Password baru minimal 6 karakter.');

  updateSheetRowByKey_('users', 'uid', uid, {
    passwordHash: hashPassword_(newPassword),
    updatedAt: new Date().toISOString(),
  });
  recordActivity_(admin, 'RESET_PASSWORD', 'Mereset password member: ' + target.fullName + ' (' + target.memberId + ').');
  return { success: true };
}

function handleAdminDeleteMember_(admin, payload) {
  var uid = toStr_(payload.uid);
  var target = findUserByUid_(uid);
  if (!target) throw httpError_(404, 'Member tidak ditemukan.');
  if (target.role === 'admin') throw httpError_(400, 'Akun Admin utama tidak dapat dihapus dari daftar member.');

  deleteSheetRowsByKey_('member_cards', 'userId', uid);
  deleteSheetRowsByKey_('users', 'uid', uid);
  recordActivity_(admin, 'DELETE_MEMBER', 'Menghapus member: ' + target.fullName + ' (' + target.memberId + ').');
  return { success: true };
}

function handleAdminCreateLibrary_(admin, payload) {
  var title = toStr_(payload.title).trim();
  var url = assertSafeHttpUrl_(payload.url, false);
  if (!title || !url) {
    throw httpError_(400, 'Judul dan URL valid (http/https) wajib diisi.');
  }
  var now = new Date().toISOString();
  var item = {
    id: 'lib-' + Utilities.getUuid().slice(0, 8),
    title: title,
    categoryId: toStr_(payload.categoryId) || 'cat-lainnya',
    url: url,
    shortDescription: toStr_(payload.shortDescription).trim(),
    fullDescription: toStr_(payload.fullDescription).trim(),
    thumbnailURL: assertSafeHttpUrl_(payload.thumbnailURL, true),
    icon: toStr_(payload.icon) || 'Globe',
    badge: toStr_(payload.badge).trim(),
    isPublished: payload.isPublished !== undefined ? Boolean(payload.isPublished) : true,
    isFeatured: Boolean(payload.isFeatured),
    sortOrder: toNum_(payload.sortOrder, 1),
    createdAt: now,
    updatedAt: now,
  };
  appendSheetObject_('library', item);
  recordActivity_(admin, 'CREATE_LIBRARY', 'Menambahkan Library URL: ' + title + '.');
  return { item: item };
}

function handleAdminUpdateLibrary_(admin, payload) {
  var id = toStr_(payload.id);
  var items = getAllLibrary_();
  var existing = null;
  for (var i = 0; i < items.length; i++) {
    if (items[i].id === id) existing = items[i];
  }
  if (!existing) throw httpError_(404, 'Item Library tidak ditemukan.');

  var updates = {
    title: payload.title !== undefined ? toStr_(payload.title).trim() : existing.title,
    categoryId: payload.categoryId !== undefined ? toStr_(payload.categoryId) : existing.categoryId,
    url: payload.url !== undefined ? assertSafeHttpUrl_(payload.url, false) : existing.url,
    shortDescription:
      payload.shortDescription !== undefined ? toStr_(payload.shortDescription).trim() : existing.shortDescription,
    fullDescription:
      payload.fullDescription !== undefined ? toStr_(payload.fullDescription).trim() : existing.fullDescription,
    thumbnailURL:
      payload.thumbnailURL !== undefined ? assertSafeHttpUrl_(payload.thumbnailURL, true) : existing.thumbnailURL,
    icon: payload.icon !== undefined ? toStr_(payload.icon) : existing.icon,
    badge: payload.badge !== undefined ? toStr_(payload.badge).trim() : existing.badge,
    isPublished: payload.isPublished !== undefined ? Boolean(payload.isPublished) : existing.isPublished,
    isFeatured: payload.isFeatured !== undefined ? Boolean(payload.isFeatured) : existing.isFeatured,
    sortOrder: payload.sortOrder !== undefined ? toNum_(payload.sortOrder, existing.sortOrder) : existing.sortOrder,
    updatedAt: new Date().toISOString(),
  };
  updateSheetRowByKey_('library', 'id', id, updates);
  var fresh = Object.assign({}, existing, updates);
  recordActivity_(admin, 'UPDATE_LIBRARY', 'Memperbarui Library URL: ' + fresh.title + '.');
  return { item: fresh };
}

function handleAdminDeleteLibrary_(admin, payload) {
  var id = toStr_(payload.id);
  var deleted = deleteSheetRowsByKey_('library', 'id', id);
  if (!deleted) throw httpError_(404, 'Item Library tidak ditemukan.');
  recordActivity_(admin, 'DELETE_LIBRARY', 'Menghapus item Library (' + id + ').');
  return { success: true };
}

function handleAdminCreateCategory_(admin, payload) {
  var categoryName = toStr_(payload.categoryName).trim();
  if (!categoryName) throw httpError_(400, 'Nama kategori wajib diisi.');
  var category = {
    id: 'cat-' + Utilities.getUuid().slice(0, 8),
    categoryName: categoryName,
    description: toStr_(payload.description).trim(),
    icon: toStr_(payload.icon) || 'FolderOpen',
    sortOrder: toNum_(payload.sortOrder, 1),
    isActive: payload.isActive !== undefined ? Boolean(payload.isActive) : true,
  };
  appendSheetObject_('categories', category);
  recordActivity_(admin, 'CREATE_CATEGORY', 'Menambahkan kategori Library: ' + categoryName + '.');
  return { category: category };
}

function handleAdminUpdateCategory_(admin, payload) {
  var id = toStr_(payload.id);
  var cats = getAllCategories_();
  var existing = null;
  for (var i = 0; i < cats.length; i++) {
    if (cats[i].id === id) existing = cats[i];
  }
  if (!existing) throw httpError_(404, 'Kategori tidak ditemukan.');
  var updates = {
    categoryName: payload.categoryName !== undefined ? toStr_(payload.categoryName).trim() : existing.categoryName,
    description: payload.description !== undefined ? toStr_(payload.description).trim() : existing.description,
    icon: payload.icon !== undefined ? toStr_(payload.icon) : existing.icon,
    sortOrder: payload.sortOrder !== undefined ? toNum_(payload.sortOrder, existing.sortOrder) : existing.sortOrder,
    isActive: payload.isActive !== undefined ? Boolean(payload.isActive) : existing.isActive,
  };
  updateSheetRowByKey_('categories', 'id', id, updates);
  var fresh = Object.assign({}, existing, updates);
  recordActivity_(admin, 'UPDATE_CATEGORY', 'Memperbarui kategori Library: ' + fresh.categoryName + '.');
  return { category: fresh };
}

function handleAdminDeleteCategory_(admin, payload) {
  var id = toStr_(payload.id);
  var deleted = deleteSheetRowsByKey_('categories', 'id', id);
  if (!deleted) throw httpError_(404, 'Kategori tidak ditemukan.');
  recordActivity_(admin, 'DELETE_CATEGORY', 'Menghapus kategori Library (' + id + ').');
  return { success: true };
}

function handleAdminListCards_() {
  var members = getAllMembersSafe_();
  var settings = getSettings_();
  var bundles = members.map(function (member) {
    return {
      user: member,
      card: ensureCardForUser_(member, settings),
    };
  });
  return { cards: bundles, settings: settings };
}

function handleAdminUpdateCard_(admin, payload) {
  var userId = toStr_(payload.userId);
  var member = findUserByUid_(userId);
  if (!member) throw httpError_(404, 'Member tidak ditemukan.');
  delete member.passwordHash;
  var settings = getSettings_();
  var card = ensureCardForUser_(member, settings);
  var now = new Date().toISOString();

  var cardUpdates = {
    templateId: payload.templateId !== undefined ? toStr_(payload.templateId) : card.templateId,
    showPhoto: payload.showPhoto !== undefined ? Boolean(payload.showPhoto) : card.showPhoto,
    showQR: payload.showQR !== undefined ? Boolean(payload.showQR) : card.showQR,
    cardStatus: payload.cardStatus !== undefined ? toStr_(payload.cardStatus) : card.cardStatus,
    issueDate: payload.issueDate !== undefined ? toStr_(payload.issueDate) : card.issueDate,
    expiryDate: payload.expiryDate !== undefined ? toStr_(payload.expiryDate) : card.expiryDate,
    customNote: payload.customNote !== undefined ? toStr_(payload.customNote) : card.customNote,
    updatedAt: now,
  };
  updateSheetRowByKey_('member_cards', 'id', card.id, cardUpdates);

  if (payload.memberCategory !== undefined || payload.cardStatus !== undefined || payload.expiryDate !== undefined) {
    var userUpdates = { updatedAt: now };
    if (payload.memberCategory !== undefined) userUpdates.memberCategory = toStr_(payload.memberCategory);
    if (payload.cardStatus !== undefined) userUpdates.status = toStr_(payload.cardStatus);
    if (payload.expiryDate !== undefined) userUpdates.expiryDate = toStr_(payload.expiryDate);
    updateSheetRowByKey_('users', 'uid', userId, userUpdates);
    member = findUserByUid_(userId);
    delete member.passwordHash;
  }

  var freshCard = Object.assign({}, card, cardUpdates);
  recordActivity_(admin, 'UPDATE_CARD', 'Memperbarui konfigurasi Member Card: ' + member.fullName + '.');
  return { bundle: { user: member, card: freshCard } };
}

function handleAdminUpdateSettings_(admin, payload) {
  var existing = getSettings_();
  var now = new Date().toISOString();
  var updated = {
    id: 'global',
    appName: payload.appName !== undefined ? toStr_(payload.appName).trim() : existing.appName,
    subtitle: payload.subtitle !== undefined ? toStr_(payload.subtitle).trim() : existing.subtitle,
    portalDescription:
      payload.portalDescription !== undefined ? toStr_(payload.portalDescription).trim() : existing.portalDescription,
    brandName: payload.brandName !== undefined ? toStr_(payload.brandName).trim() : existing.brandName,
    registrationNote:
      payload.registrationNote !== undefined ? toStr_(payload.registrationNote).trim() : existing.registrationNote,
    logoURL: payload.logoURL !== undefined ? assertSafeHttpUrl_(payload.logoURL, true) : existing.logoURL,
    primaryColor: payload.primaryColor !== undefined ? toStr_(payload.primaryColor) : existing.primaryColor,
    accentColor: payload.accentColor !== undefined ? toStr_(payload.accentColor) : existing.accentColor,
    defaultCardTemplate:
      payload.defaultCardTemplate !== undefined ? toStr_(payload.defaultCardTemplate) : existing.defaultCardTemplate,
    defaultShowQR: payload.defaultShowQR !== undefined ? Boolean(payload.defaultShowQR) : existing.defaultShowQR,
    defaultShowPhoto: payload.defaultShowPhoto !== undefined ? Boolean(payload.defaultShowPhoto) : existing.defaultShowPhoto,
    defaultExpiryMonths:
      payload.defaultExpiryMonths !== undefined
        ? toNum_(payload.defaultExpiryMonths, existing.defaultExpiryMonths)
        : existing.defaultExpiryMonths,
    updatedAt: now,
  };

  var ok = updateSheetRowByKey_('settings', 'id', 'global', updated);
  if (!ok) {
    appendSheetObject_('settings', updated);
  }
  recordActivity_(admin, 'UPDATE_SETTINGS', 'Memperbarui pengaturan branding dan kartu aplikasi.');
  return { settings: updated };
}
