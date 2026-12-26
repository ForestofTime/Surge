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

// 原版的专用广告位即使缺字段也写入 []。未知结构和混合业务响应不补字段。
function clearList(body, field, fillMissing = true) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  const value = body[field];
  if (value == null) {
    if (!fillMissing) return false;
  } else if (!Array.isArray(value) || !value.length) {
    return false;
  }
  body[field] = [];
  return true;
}

function cleanHomeArea(payload) {
  const areaList = payload && payload.rspBody && payload.rspBody.areaList;
  if (!Array.isArray(areaList)) return false;
  const blockedAreaIds = new Set(['20230710006', '20230710018', '20230710032', '20230710102']);
  let changed = false;
  for (const area of areaList) {
    if (!area) continue;
    if (blockedAreaIds.has(String(area.areaId))) {
      if (clearList(area, 'moduleList')) changed = true;
      continue;
    }
    if (!Array.isArray(area.moduleList)) continue;
    const keep = area.moduleList.filter((item) => String(item && item.moduleId) !== '1');
    if (keep.length !== area.moduleList.length) {
      area.moduleList = keep;
      changed = true;
    }
  }
  return changed;
}

function cleanNavigation(payload, fillMissing) {
  const list = payload && payload.rspBody && payload.rspBody.classificationList;
  if (!Array.isArray(list)) return false;
  let changed = false;
  for (const item of list) {
    if (clearList(item, 'bannerList', fillMissing)) changed = true;
  }
  return changed;
}

// 12.5.9 同一路径也返回首屏业务卡。只识别已观察到的追加批次，不单凭响应大小清空页面。
function isHomeFeedBatch() {
  const request = $request.headers;
  const body = $response.body;
  return $request.method === 'POST'
    && /^ChinaMobile\/12\.5\.9(?:\s|$)/i.test(getHeader(request, 'user-agent'))
    && Number(getHeader(request, 'x-qen')) === 14
    && Number(getHeader(request, 'content-length')) === 1068
    && Number(getHeader($response.headers, 'x-pen')) === 14
    && typeof body === 'string' && body.length >= 180000 && body.length <= 200000
    && /^[A-Za-z0-9+/]+=*$/.test(body);
}

function cleanPayload(payload, pathname) {
  if (!payload) return false;
  if (payload.retCode != null && !['000000', '0'].includes(String(payload.retCode))) return false;
  if (pathname.endsWith('/init/startInit')) return cleanStartInit(payload);
  if (pathname.endsWith('/newTopPullSecond/getNewTopPullList')) return clearList(payload.rspBody, 'areaList');
  if (pathname.endsWith('/emotionMarket/getEmotionMarketNew')) return clearList(payload.rspBody, 'pageList');
  if (pathname.endsWith('/homeArea/getTopAreaList') || pathname.endsWith('/homePage/getTopAreaList')) return cleanHomeArea(payload);
  if (pathname.endsWith('/navigation/getNavigationNewInfo')) return cleanNavigation(payload, true);
  if (pathname.endsWith('/bottomNavigationService/getNavigationInfo')) return cleanNavigation(payload, false);
  if (pathname.endsWith('/friendShake/getShakeList')) return clearList(payload.rspBody, 'friendShakeDbs');
  return false;
}

(async () => {
  try {
    const splashOnly = typeof $argument === 'string' && $argument === 'splash-only';
    if (Number($response.status) !== 200) return $done({});
    const url = new URL($request.url);
    const pathname = url.pathname.replace(/\/$/, '');
    if (url.hostname === 'client.app.coc.10086.cn' && pathname === '/biz-orange/DN/homePage/getTopAreaList'
        && typeof $argument === 'string' && $argument.startsWith('home=')) {
      const flags = $argument.split('&');
      if (isHomeFeedBatch()) {
        if (!flags.includes('feed=1')) return $done({});
        return $done({
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
          body: JSON.stringify({ retCode: '000000', rspBody: { areaList: [], hasMore: false } }),
        });
      }
      if (!flags.includes('home=1')) return $done({});
    }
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

