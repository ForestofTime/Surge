/*
 * 中国移动 App 响应净化
 * 仅处理模块声明的接口；未知结构与处理异常原样放行。启动页分支保留给旧订阅。
 */

const DEFAULT_KEY = 'UVic06tpXgMNiApm';
const MODE_2_KEY = 'GS7velkJl5YT1uwQ';
const AES_IV = '9791027341711819';
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function getHeader(headers, name) {
  const wanted = name.toLowerCase();
  if (Array.isArray(headers)) {
    const entry = headers.find((item) => String(item.field || item.name || '').toLowerCase() === wanted);
    return entry && entry.value;
  }
  const key = Object.keys(headers || {}).find((item) => item.toLowerCase() === wanted);
  return key ? headers[key] : undefined;
}

function getMode(headerName) {
  const value = Number(getHeader($response.headers, headerName));
  return Number.isFinite(value) ? value : 2;
}

function decodeBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function encodeBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

async function importAesKey(mode) {
  const key = mode === 2 ? MODE_2_KEY : DEFAULT_KEY;
  return crypto.subtle.importKey('raw', encoder.encode(key), { name: 'AES-CBC' }, false, [
    'decrypt',
    'encrypt',
  ]);
}

async function decryptResponse(mode, envelope) {
  let ciphertext = $response.body;
  if (mode === 1) {
    ciphertext = (envelope || JSON.parse(ciphertext)).body;
  }
  if (typeof ciphertext !== 'string' || !ciphertext) {
    throw new Error('empty ciphertext');
  }
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-CBC', iv: encoder.encode(AES_IV) },
    await importAesKey(mode),
    decodeBase64(ciphertext),
  );
  return JSON.parse(decoder.decode(plaintext));
}

async function encryptResponse(payload, mode, envelope) {
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-CBC', iv: encoder.encode(AES_IV) },
    await importAesKey(mode),
    encoder.encode(JSON.stringify(payload)),
  );
  const body = encodeBase64(new Uint8Array(ciphertext));
  return mode === 1 ? JSON.stringify({ ...envelope, body }) : body;
}

// 独立开屏模块不写入完整版的业务开关，也不为未知版本补造字段。
function cleanSplashOnly(payload) {
  const body = payload && payload.rspBody;
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  if (!('startImgurl' in body || 'sdkAdWaitTime' in body)) return false;
  let changed = false;
  for (const [key, value] of Object.entries({ startImgurl: '', actionUrl: '', sdkAdWaitTime: -1 })) {
    if (Object.prototype.hasOwnProperty.call(body, key) && body[key] !== value) {
      body[key] = value;
      changed = true;
    }
  }
  return changed;
}

function cleanStartInit(payload) {
  const body = payload && payload.rspBody;
  if (!body || typeof body !== 'object') return false;
  body.startImgurl = '';
  body.actionUrl = '';
  body.riskSwitch = '1';
  body.mZoneSwitchState = '0';
  body.appletLogSwitch = '0';
  body.gsmIsShow = '0';
  body.sdkAdWaitTime = -1;
  return true;
}

function clearList(payload, field) {
  const body = payload && payload.rspBody;
  if (!body || !Array.isArray(body[field]) || !body[field].length) return false;
  body[field] = [];
  return true;
}

function cleanHomeArea(payload) {
  const areaList = payload && payload.rspBody && payload.rspBody.areaList;
  if (!Array.isArray(areaList)) return false;
  const blockedAreaIds = new Set(['20230710006', '20230710018', '20230710032', '20230710102']);
  let changed = false;
  for (const area of areaList) {
    if (!area || !Array.isArray(area.moduleList)) continue;
    const keep = blockedAreaIds.has(String(area.areaId)) ? []
      : area.moduleList.filter((item) => String(item && item.moduleId) !== '1');
    if (keep.length !== area.moduleList.length) {
      area.moduleList = keep;
      changed = true;
    }
  }
  return changed;
}

function cleanNavigation(payload) {
  const list = payload && payload.rspBody && payload.rspBody.classificationList;
  if (!Array.isArray(list)) return false;
  let changed = false;
  for (const item of list) {
    if (item && Array.isArray(item.bannerList) && item.bannerList.length) {
      item.bannerList = [];
      changed = true;
    }
  }
  return changed;
}

function cleanPayload(payload, pathname) {
  if (pathname.endsWith('/init/startInit')) return cleanStartInit(payload);
  if (pathname.endsWith('/newTopPullSecond/getNewTopPullList')) return clearList(payload, 'areaList');
  if (pathname.endsWith('/emotionMarket/getEmotionMarketNew')) return clearList(payload, 'pageList');
  if (pathname.endsWith('/homeArea/getTopAreaList') || pathname.endsWith('/homePage/getTopAreaList')) return cleanHomeArea(payload);
  if (pathname.endsWith('/navigation/getNavigationNewInfo') || pathname.endsWith('/bottomNavigationService/getNavigationInfo')) return cleanNavigation(payload);
  if (pathname.endsWith('/friendShake/getShakeList')) return clearList(payload, 'friendShakeDbs');
  return false;
}

(async () => {
  try {
    const splashOnly = typeof $argument === 'string' && $argument === 'splash-only';
    if (Number($response.status) !== 200) return $done({});
    const pathname = new URL($request.url).pathname.replace(/\/$/, '');
    const clean = payload => splashOnly ? cleanSplashOnly(payload) : cleanPayload(payload, pathname);
    const decryptMode = getMode('x-pen');
    const encryptMode = getMode('r-token');
    let envelope;
    if (/^\s*\{/.test($response.body)) {
      envelope = JSON.parse($response.body);
      if (envelope.rspBody) {
        return $done(clean(envelope) ? { body: JSON.stringify(envelope) } : {});
      }
    }
    const payload = await decryptResponse(decryptMode, envelope);
    if (!clean(payload)) return $done({});
    $done({ body: await encryptResponse(payload, encryptMode, envelope) });
  } catch (error) {
    console.log('中国移动去广告：响应无法处理，原样放行');
    $done({});
  }
})();

