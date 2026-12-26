const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const repoRoot = path.resolve(__dirname, '../..');
const modulePath = path.join(repoRoot, 'Module/ChinaMobile.sgmodule');
const scriptPath = path.join(repoRoot, 'JS/ChinaMobileAds.js');
const readIfPresent = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '');
const moduleText = readIfPresent(modulePath);
const scriptText = readIfPresent(scriptPath);
const splashModule = fs.readFileSync(path.join(repoRoot, 'Module/ChinaMobileSplash.sgmodule'), 'utf8');
const splashArgument = 'splash-only';

const KEYS = {
  default: Buffer.from('UVic06tpXgMNiApm'),
  mode2: Buffer.from('GS7velkJl5YT1uwQ'),
};
const IV = Buffer.from('9791027341711819');

function encryptPayload(value, mode = 14) {
  const cipher = crypto.createCipheriv('aes-128-cbc', mode === 2 ? KEYS.mode2 : KEYS.default, IV);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(value), 'utf8'),
    cipher.final(),
  ]).toString('base64');
  return mode === 1 ? JSON.stringify({ body: encrypted }) : encrypted;
}

function decryptPayload(body, mode = 14) {
  const envelope = mode === 1 ? JSON.parse(body).body : body;
  const decipher = crypto.createDecipheriv('aes-128-cbc', mode === 2 ? KEYS.mode2 : KEYS.default, IV);
  return JSON.parse(Buffer.concat([
    decipher.update(Buffer.from(envelope, 'base64')),
    decipher.final(),
  ]).toString('utf8'));
}

async function runScript({ url, data, decryptMode = 14, encryptMode = 14, rawBody, argument, status = 200, method, headers }) {
  let result;
  const execution = vm.runInNewContext(scriptText, {
    $request: { url, method, headers },
    $argument: argument,
    $response: {
      status,
      body: rawBody ?? encryptPayload(data, decryptMode),
      headers: { 'X-Pen': String(decryptMode), 'R-Token': String(encryptMode) },
    },
    $done(value) {
      result = value;
    },
    crypto: crypto.webcrypto,
    TextEncoder,
    TextDecoder,
    URL,
    atob,
    btoa,
    console: { log() {} },
  });
  await execution;
  return result;
}

const localRules = splashModule.split('[Map Local]')[1].split('[Script]')[0].split('\n')
  .map(line => line.trim()).filter(line => line && !line.startsWith('#'));

test('splash v4 returns a minimal no-splash startup response instead of a blank', () => {
  assert.deepEqual(splashModule.match(/^\[.+\]$/gm), ['[Map Local]', '[Script]', '[MITM]']);
  assert.match(splashModule, /^#!version=4$/m);
  assert.match(splashModule, /^hostname = %APPEND% client\.app\.coc\.10086\.cn, clientaccess\.10086\.cn, res\.app\.coc\.10086\.cn, img\.app\.coc\.10086\.cn$/m);
  assert.equal(localRules.length, 2);
  const [, pattern, data] = localRules[0].match(/^(\S+) data-type=text data=(".*?") status-code=200 header="Content-Type:application\/json" header="Cache-Control:no-store"$/);
  assert.deepEqual(JSON.parse(JSON.parse(data)), { retCode: '000000',
    rspBody: { startImgurl: '', startImgUrl: '', actionUrl: '', sdkAdWaitTime: -1 } });
  assert.ok(pattern.startsWith('(?i)'));
  const re = new RegExp(pattern.slice(4), 'i');
  for (const host of ['client.app.coc.10086.cn', 'clientaccess.10086.cn']) {
    const base = 'https://' + host + '/biz-orange/DN/init/startInit';
    for (const suffix of ['', '?a=1', '/']) assert.ok(re.test(base + suffix));
    for (const suffix of ['More', '/other', '.backup']) assert.ok(!re.test(base + suffix));
    assert.ok(!re.test(base.replace('https:', 'http:')));
    assert.ok(!re.test(base.replace(host, 'h.app.coc.10086.cn')));
    assert.ok(!re.test(base.replace('/init/startInit', '/uamonekeylogin/autoLogin')));
    assert.ok(!re.test(base.replace(host, host + '.example.org')));
    for (const other of ['init/getNavigation','homePage/getTopAreaList','payFeesQuery/getPayFeesQueryInfo',
      'balance/getBalanceRule','account/getAppletPreloadInfo']) {
      assert.ok(!re.test(base.replace('init/startInit', other) + '?next=startInit'));
    }
  }
});

test('splash blocks primary and fallback creative requests, not shared CDN artwork', () => {
  const [, pattern] = localRules[1].match(/^\(\?i\)(\S+) data-type=text data="" status-code=404 header="Cache-Control:no-store"$/);
  const re = new RegExp(pattern, 'i');
  const root = 'https://res.app.coc.10086.cn/qwhdcdn_cmcc-cs_cn/prd-mgcenter/';
  const size = '?width=1320.00&fmt=webp&height=2347.00';
  assert.ok(re.test(root + 'a4dac27dcb9b4150994c1f26e6a934ab.jpg'));
  assert.ok(re.test(root + 'rotated.jpg' + size));
  const backup = root.replace('res.', 'img.');
  assert.ok(re.test(backup + 'a4dac27dcb9b4150994c1f26e6a934ab.jpg' + size));
  assert.ok(re.test(backup + 'rotated.jpg' + size));
  for (const id of ['3388c5cdf2ac49708e697700328ebc12', '1be55af0093d452abb3ce43e69b7bff1']) {
    for (const host of [root, backup]) assert.ok(re.test(host + id + '.jpg?fmt=webp'));
  }
  assert.ok(!re.test(backup + 'normal.jpg?width=1320&height=2868'));
  assert.ok(!re.test(root.replace('res.', 'other.') + 'rotated.jpg' + size));
  assert.ok(re.test(root + 'next.webp?height=2347&width=1320&fmt=webp'));
  for (const suffix of ['', '?width=1320.00&fmt=webp&height=2868.00', '?width=158&height=158',
    '?width=1320&height=23470', '?xwidth=1320&height=2347', '?width=1320&height=70.40']) {
    assert.ok(!re.test(root + 'normal.jpg' + suffix), suffix);
  }
  assert.ok(!re.test(root + 'archive.zip' + size));
  assert.ok(!re.test(root.replace('prd-mgcenter', 'other') + 'normal.png' + size));
  assert.ok(!re.test(root.replace('.cn/', '.cn.example.org/') + 'normal.png' + size));
});

test('undimensioned WebP variants require a matching splash canvas and successful response', () => {
  const [, pattern] = splashModule.match(/type=http-response,pattern=\(\?i\)([^,]+),script-path=.*\/JS\/ChinaMobileSplashImage\.js\?v=4,requires-body=true,binary-body-mode=true/);
  const re = new RegExp(pattern, 'i');
  const url = 'https://img.app.coc.10086.cn/qwhdcdn_cmcc-cs_cn/prd-mgcenter/' + 'f'.repeat(32) + '.jpg?fmt=webp';
  assert.ok(re.test(url));
  assert.ok(re.test(url.replace('img.', 'res.')));
  assert.ok(!re.test(url.replace('prd-mgcenter', 'other')));
  assert.ok(!re.test(url + '&width=1320&height=2868'));
  const script = fs.readFileSync(path.join(repoRoot, 'JS/ChinaMobileSplashImage.js'), 'utf8');
  function run(body, status = 200) {
    let result;
    vm.runInNewContext(script, { $response: { body, status }, Uint8Array, $done: v => { result = v; } });
    return result;
  }
  for (const extended of [false, true]) {
    const data = Buffer.alloc(40);
    data.write('RIFF');
    data.writeUInt32LE(32, 4);
    data.write(extended ? 'WEBPVP8X' : 'WEBPVP8 ', 8);
    data.writeUInt32LE(extended ? 10 : 20, 16);
    if (!extended) data.set([0x9d, 1, 0x2a], 23);
    const setSize = (w, h) => {
      data.writeUInt16LE(extended ? w - 1 : w, extended ? 24 : 26);
      data.writeUInt16LE(extended ? h - 1 : h, extended ? 27 : 28);
    };
    setSize(1242, 2208);
    assert.equal(run(data).status, 404);
    assert.equal(run(data).body.length, 0);
    assert.equal(run(data, 206).status, undefined);
    assert.equal(run(data.subarray(0, 30)).status, undefined);
    setSize(1320, 2868);
    assert.equal(run(data).status, undefined);
    setSize(1242, 2220);
    assert.equal(run(data).status, undefined);
  }
});

test('splash mode preserves business switches and envelope across response formats', async () => {
  const url = 'https://clientaccess.10086.cn/biz-orange/DN/init/startInit?a=1';
  const data = { rspBody: { startImgurl: 'ad', actionUrl: 'link', sdkAdWaitTime: 3,
    riskSwitch: '0', mZoneSwitchState: '1', appletLogSwitch: '1', gsmIsShow: '1', keep: true } };
  const expected = { rspBody: { ...data.rspBody, startImgurl: '', actionUrl: '', sdkAdWaitTime: -1 } };
  for (const mode of [1, 2, 14, 'plain']) {
    let rawBody = mode === 'plain' ? JSON.stringify(data) : encryptPayload(data, mode);
    if (mode === 1) rawBody = JSON.stringify({ ...JSON.parse(rawBody), trace: 'keep' });
    const result = await runScript({ url, argument: splashArgument, rawBody, decryptMode: mode, encryptMode: mode });
    if (mode === 1) assert.equal(JSON.parse(result.body).trace, 'keep');
    assert.deepEqual(mode === 'plain' ? JSON.parse(result.body) : decryptPayload(result.body, mode), expected);
  }
});

test('splash mode passes through errors, unknown shapes and already clean data', async () => {
  const url = 'https://client.app.coc.10086.cn/biz-orange/DN/init/startInit';
  for (const input of [
    { status: 403, data: { rspBody: { startImgurl: 'keep' } } },
    { rawBody: 'invalid' },
    { data: { rspBody: { actionUrl: 'business' } } },
    { data: { rspBody: { startImgurl: '' } } },
  ]) {
    assert.equal(JSON.stringify(await runScript({ url, argument: splashArgument, ...input })), '{}');
  }
});

test('publishes a bounded repository-native China Mobile module', () => {
  assert.ok(moduleText, 'Module/ChinaMobile.sgmodule must exist');
  assert.ok(scriptText, 'JS/ChinaMobileAds.js must exist');
  assert.match(moduleText, /^#!name=中国移动去广告$/m);
  assert.match(moduleText, /^#!desc=.*v6$/m);
  assert.match(moduleText, /^中国移动-新版首页推广位 = .*ChinaMobileAds\.js\?v=5,argument="home=\{\{\{首页推广位\}\}\}&feed=\{\{\{首页瀑布流\}\}\}"/m);
  assert.match(moduleText, /^#!raw-url=https:\/\/raw\.githubusercontent\.com\/ForestofTime\/Surge\/main\/Module\/ChinaMobile\.sgmodule$/m);
  assert.doesNotMatch(moduleText, /script\.hub|script-path=.*(?:Yuheng0101|xchun5678)/);
  assert.match(moduleText, /script-path=https:\/\/raw\.githubusercontent\.com\/ForestofTime\/Surge\/main\/JS\/ChinaMobileAds\.js\?v=5/);
  assert.match(moduleText, /engine=webview/);
  assert.match(moduleText, /requires-body=true/);
  assert.match(moduleText, /max-size=1048576/);
  assert.doesNotMatch(moduleText, /max-size=-1/);
});

test('uses unique task names and only the six required MITM hosts', () => {
  const names = [...moduleText.matchAll(/^([^#\s][^=]+?)\s*=\s*type=http-(?:request|response)/gm)].map((match) => match[1].trim());
  assert.equal(names.length, 9);
  assert.equal(new Set(names).size, names.length);
  assert.match(moduleText, /^hostname = %APPEND% client\.app\.coc\.10086\.cn, clientaccess\.10086\.cn, h\.app\.coc\.10086\.cn, res\.app\.coc\.10086\.cn, img\.app\.coc\.10086\.cn, qwhdcdn\.cmcc-cs\.cn$/m);
  assert.doesNotMatch(moduleText, /wo\.cn|admarket\.10086\.cn|adimg\.10086\.cn/);
});

test('all switch combinations gate only their own rules, including every v4 splash layer', () => {
  const client = 'https://client.app.coc.10086.cn/biz-orange/DN/';
  const h = 'https://h.app.coc.10086.cn/biz-orange/DH/';
  const api = 'https://client.app.coc.10086.cn/biz-orange/';
  const cdn = 'https://img.app.coc.10086.cn/qwhdcdn_cmcc-cs_cn/prd-mgcenter/';
  const targets = {
    开屏广告: [client + 'init/startInit', client.replace('https:', 'http:') + 'init/startInit', client.replace('client.app.coc', 'clientaccess') + 'init/startInit/',
      cdn + 'other.jpg?height=2347&width=1320', cdn + 'b'.repeat(32) + '.jpg?fmt=webp'],
    首页下拉: [client + 'newTopPullSecond/getNewTopPullList', cdn + 'a6333f69042d4d68805d1b5dd73f1285.jpg',
      'https://qwhdcdn.cmcc-cs.cn/prd-mgcenter/a6333f69042d4d68805d1b5dd73f1285.jpg'],
    首页悬浮: [client + 'emotionMarket/getEmotionMarketNew', client + 'newMarketService/getNewMarket',
      api + 'DA/liveSuspension/getPageCode', cdn + '9f5f9f856a8849e3ab01088c9510ec7e.gif'],
    首页推广位: [h + 'homeArea/getTopAreaList',
      cdn + '7f67d5d2d4a8417da5165a1d1dc63fa7.png?fmt=webp', cdn + '5865e70c435e44b3ba18eafb5ffecfc8.jpg',
      cdn + 'd411efa9fa9243269199938c8a7fe771.png?fmt=webp', cdn + '8d8c9f8f6b7d48f3ba7aefb8ab7341e7.jpg'],
    活动弹窗: [h + 'popupWindow/getDetail', h + 'popupWindow/getDetail/?v=1', client + 'homepagePopup/getSortInfo', cdn + '28c445164a16453088023b28f151f415.png'],
    办理横幅: [client + 'bottomNavigationService/getNavigationInfo', h + 'navigation/getNavigationNewInfo'],
    我的摇一摇: [client + 'friendShake/getShakeList'],
    推广气泡: [client + 'toast/getToastRule', api + 'DH/toast/august/getToast', api + 'DH/toast/august/getPages?a=1'],
    我的推荐流: [client + 'mypage/getMyPageWaterFall', cdn + 'b33119ec070b46a1afcd71486848a936.gif'],
    首页瀑布流: [client + 'homePage/getTopAreaList'],
  };
  const names = Object.keys(targets);
  assert.deepEqual(moduleText.match(/^#!arguments=(.*)$/m)[1].split(','), names.map(k => k + ':1'));
  const lines = moduleText.split('\n').filter(l => l.includes(' data-type=') || /type=http-(request|response)/.test(l));
  assert.equal(lines.length, 22);
  for (const line of lines.filter(l => l.includes('{{{开屏广告}}}'))) {
    const original = line.replace('中国移动全面-', '中国移动-').replace('(?={{{开屏广告}}}0086\\.)', '');
    if (line.includes('/init/startInit')) {
      assert.ok(splashModule.includes(original.split(' ')[0].replace('https?', 'https')));
    } else {
      assert.ok(splashModule.includes(original));
    }
  }
  for (let mask = 0; mask < 2 ** names.length; mask++) {
    const enabled = name => Number(Boolean(mask & (1 << names.indexOf(name))));
    const rules = lines.map(line => {
      const pattern = line.match(/pattern=([^,]+)/)?.[1] || line.split(' ')[0];
      const source = pattern.replace(/\{\{\{([^}]+)\}\}\}/g, (_, key) => String(enabled(key)));
      return source.startsWith('(?i)') ? new RegExp(source.slice(4), 'i') : new RegExp(source);
    });
    for (const name of names) {
      for (const url of targets[name]) {
        const expected = name === '首页瀑布流' ? enabled(name) + (enabled(name) || enabled('首页推广位')) : enabled(name);
        assert.equal(rules.filter(re => re.test(url)).length, expected, name + ':' + mask);
      }
    }
    for (const url of [client + 'init/getNavigation', api + 'LN/uamonekeylogin/autoLogin',
      h + 'popupWindow/getDetailExtra', client + 'init/startInitExtra', client + 'homePage/getTopAreaListExtra', client + 'myPageNew/getMyPageNew', h + 'MyPage/getFamilyCube',
      client + 'toast/getToastRuleExtra', api + 'DH/toast/august/getToastDetail', api + 'DH/msg/ph/unReadTotal', client + 'multipleInterfaces/aggregationData',
      api + 'SHS/balance/getBalanceRule', api + 'BN/payFeesQuery/getPayFeesQueryInfo',
      cdn + 'f64a87e2ad5c466da8bd97e82c9a2f77.png?fmt=webp', cdn + '3035cf3a21a44d33b912ac7d492ff3d6.png',
      cdn + '192a044921fc4dc3988f219b28fd51c9.png']) {
      assert.ok(!rules.some(re => re.test(url)), url);
    }
  }
});

test('12.5.9 feed is answered before download, independent of response size', () => {
  assert.match(moduleText, /^中国移动-首页瀑布流 = type=http-request,.*ChinaMobileFeed\.js\?v=6,requires-body=true/m);
  const feed = fs.readFileSync(path.join(repoRoot, 'JS/ChinaMobileFeed.js'), 'utf8');
  const url = 'https://client.app.coc.10086.cn/biz-orange/DN/homePage/getTopAreaList';
  const headers = { 'User-Agent': 'ChinaMobile/12.5.9 iOS', 'content-length': '1068', 'X-Qen': '14' };
  function run(overrides) {
    const results = [];
    vm.runInNewContext(feed, {
      $request: { url, method: 'POST', headers, body: 'A'.repeat(1068), ...overrides },
      $done: value => results.push(value),
    });
    assert.equal(results.length, 1);
    return JSON.parse(JSON.stringify(results[0]));
  }
  for (const target of [url, url + '/?v=1']) {
    assert.deepEqual(run({ url: target }), { response: { status: 204, headers: { 'Cache-Control': 'no-store' } } });
  }
  for (const override of [
    { headers: { ...headers, 'content-length': '984' }, body: 'A'.repeat(984) },
    { headers: { ...headers, 'content-length': '984' } }, { body: undefined },
    { body: ' '.repeat(1068) }, { method: 'GET' }, { headers: {} },
    { headers: { ...headers, 'X-Qen': '2' } },
    { headers: { ...headers, 'User-Agent': 'ChinaMobile/12.5.90 iOS' } },
    { url: url + 'Other' }, { url: url.replace('client.', 'other.') },
    { url: url.replace('homePage/getTopAreaList', 'multipleInterfaces/aggregationData') },
  ]) assert.deepEqual(run(override), {});
});

test('response fallback only empties a matching second batch and leaves primary requests alone', async () => {
  const url = 'https://client.app.coc.10086.cn/biz-orange/DN/homePage/getTopAreaList';
  const headers = { 'User-Agent': 'ChinaMobile/12.5.9 iOS', 'Content-Length': '1068', 'X-Qen': '14' };
  const input = { url, headers, rawBody: 'A'.repeat(189824), method: 'POST', argument: 'home=1&feed=1' };
  for (const home of [0, 1]) {
    const filtered = await runScript({ ...input, argument: 'home=' + home + '&feed=1' });
    assert.deepEqual(JSON.parse(filtered.body), { retCode: '000000', rspBody: { areaList: [], hasMore: false } });
    assert.equal(filtered.headers['Cache-Control'], 'no-store');
    assert.equal((await runScript({ ...input, argument: 'home=' + home + '&feed=0' })).body, undefined);
    const rawBody = JSON.stringify({ rspBody: { areaList: [{ moduleList: [{ moduleId: '1' }] }] } });
    const primary = await runScript({ ...input, rawBody, argument: 'home=' + home + '&feed=1' });
    assert.equal(Boolean(primary.body), Boolean(home));
  }
  for (const override of [
    { method: 'GET' }, { status: 503 }, { decryptMode: 2 }, { headers: {} },
    { headers: { ...headers, 'Content-Length': '984' } }, { headers: { ...headers, 'X-Qen': '2' } },
    { headers: { ...headers, 'User-Agent': 'ChinaMobile/12.6.0' } },
    { rawBody: 'A'.repeat(98264) }, { rawBody: 'A'.repeat(287040) },
    { url: url.replace('homePage/getTopAreaList', 'myPageNew/getMyPageNew') },
  ]) {
    assert.equal((await runScript({ ...input, ...override })).body, undefined);
  }
});

test('campaign-only mappings return local JSON without caching or redirecting', () => {
  const maps = moduleText.split('[Map Local]')[1].split('[Script]')[0].split('\n')
    .filter(l => l.startsWith('^https://client') && l.includes('biz-orange/'));
  assert.equal(maps.length, 4);
  for (const rule of maps) {
    const [, data] = rule.match(/ data=(".*?") status-code=200 header="Content-Type:application\/json\|Cache-Control:no-store"$/);
    const result = JSON.parse(JSON.parse(data));
    assert.equal(result.retCode, '000000');
    assert.ok(Object.values(result.rspBody).every(v => v === false || (Array.isArray(v) && v.length === 0)));
  }
});

test('new home and navigation paths keep business fields and skip unknown data', async () => {
  const base = 'https://client.app.coc.10086.cn/biz-orange/DN/';
  for (const [path, field, before, after] of [
    ['homePage/getTopAreaList', 'areaList', { moduleList: [{ moduleId: '1' }, { moduleId: 'service' }] },
      { moduleList: [{ moduleId: 'service' }] }],
    ['bottomNavigationService/getNavigationInfo', 'classificationList', { bannerList: [1], tab: 'service' },
      { bannerList: [], tab: 'service' }],
  ]) {
    const url = base + path + '/?v=1';
    const rawBody = JSON.stringify({ rspBody: { [field]: [before], keep: true } });
    assert.deepEqual(JSON.parse((await runScript({ url, rawBody })).body).rspBody, { [field]: [after], keep: true });
    for (const input of [{ status: 503, rawBody }, { data: { rspBody: { [field]: [{ tab: 'service' }] } } }]) {
      assert.equal(JSON.stringify(await runScript({ url, ...input })), '{}');
    }
  }
});

test('cleans startup advertising fields and preserves sibling business data', async () => {
  const source = {
    retCode: '000000',
    rspBody: {
      startImgurl: 'https://example.com/splash.jpg',
      actionUrl: 'cmcc://campaign',
      riskSwitch: '0',
      mZoneSwitchState: '1',
      appletLogSwitch: '1',
      gsmIsShow: '1',
      sdkAdWaitTime: 5,
      navigation: ['home', 'service'],
    },
    traceId: 'keep',
  };
  const result = await runScript({
    url: 'https://client.app.coc.10086.cn/biz-orange/DN/init/startInit',
    data: source,
  });
  const output = decryptPayload(result.body);
  assert.equal(output.rspBody.startImgurl, '');
  assert.equal(output.rspBody.actionUrl, '');
  assert.equal(output.rspBody.riskSwitch, '1');
  assert.equal(output.rspBody.mZoneSwitchState, '0');
  assert.equal(output.rspBody.appletLogSwitch, '0');
  assert.equal(output.rspBody.gsmIsShow, '0');
  assert.equal(output.rspBody.sdkAdWaitTime, -1);
  assert.deepEqual(output.rspBody.navigation, source.rspBody.navigation);
  assert.equal(output.traceId, 'keep');

  // 全面版直接本地应答，必须核对实际返回值，不能只验证旧脚本。
  const rule = moduleText.split('\n').find(line => line.includes('/init/startInit'));
  const data = rule.match(/ data=(".*?") status-code=200 /)[1];
  const { navigation, ...startup } = output.rspBody;
  assert.deepEqual(JSON.parse(JSON.parse(data)), { retCode: '000000', rspBody: { ...startup, startImgUrl: '' } });
  assert.match(moduleText, /popupWindow.* data-type=text data="" status-code=200$/m);
});

test('filters only known home-area ad slots', async () => {
  const source = {
    rspBody: {
      areaList: [
        { areaId: '20230710006', moduleList: [{ moduleId: 'business-a' }] },
        { areaId: 'normal', moduleList: [{ moduleId: '1' }, { moduleId: 1 }, { moduleId: 'business-b' }] },
        { areaId: 'business', moduleList: [{ moduleId: 'business-c' }] },
        { areaId: '20230710018', moduleList: null },
        { areaId: 20230710032 },
        { areaId: '20230710102', moduleList: [{ moduleId: '2' }] },
        { areaId: 'other' },
      ],
    },
  };
  const result = await runScript({
    url: 'https://h.app.coc.10086.cn/biz-orange/DH/homeArea/getTopAreaList',
    data: source,
  });
  const output = decryptPayload(result.body);
  assert.deepEqual(output.rspBody.areaList[0].moduleList, []);
  assert.deepEqual(output.rspBody.areaList[1].moduleList, [{ moduleId: 'business-b' }]);
  assert.deepEqual(output.rspBody.areaList[2].moduleList, source.rspBody.areaList[2].moduleList);
  assert.deepEqual(output.rspBody.areaList.slice(3, 6).map(a => a.moduleList), [[], [], []]);
  assert.deepEqual(output.rspBody.areaList[6], { areaId: 'other' });
});

test('legacy slots normalize missing and null lists without altering errors or unknown objects', async () => {
  for (const [path, field] of [
    ['newTopPullSecond/getNewTopPullList', 'areaList'],
    ['emotionMarket/getEmotionMarketNew', 'pageList'],
    ['friendShake/getShakeList', 'friendShakeDbs'],
  ]) {
    const url = 'https://client.app.coc.10086.cn/biz-orange/DN/' + path;
    const run = (rspBody, retCode = '000000') => runScript({ url, rawBody: JSON.stringify({ retCode, rspBody }) });
    for (const value of [null, undefined]) {
      const result = await run({ keep: true, [field]: value });
      assert.deepEqual(JSON.parse(result.body).rspBody, { keep: true, [field]: [] });
    }
    assert.equal(JSON.stringify(await run({ [field]: [1] }, 'error')), '{}');
    for (const value of [[], { keep: true }]) {
      assert.equal(JSON.stringify(await run({ [field]: value })), '{}');
    }
  }
  const url = 'https://h.app.coc.10086.cn/biz-orange/DH/navigation/getNavigationNewInfo/';
  const rawBody = JSON.stringify({ rspBody: { classificationList: [{ tab: 'service' }, { bannerList: null }, null] } });
  assert.deepEqual(JSON.parse((await runScript({ url, rawBody })).body).rspBody.classificationList,
    [{ tab: 'service', bannerList: [] }, { bannerList: [] }, null]);
});

test('cleans the remaining supplied response families', async () => {
  const cases = [
    ['/biz-orange/DN/newTopPullSecond/getNewTopPullList', { rspBody: { areaList: [1], keep: true } }, 'areaList'],
    ['/biz-orange/DN/emotionMarket/getEmotionMarketNew', { rspBody: { pageList: [1], keep: true } }, 'pageList'],
    ['/biz-orange/DN/friendShake/getShakeList', { rspBody: { friendShakeDbs: [1], keep: true } }, 'friendShakeDbs'],
  ];
  for (const [pathname, source, field] of cases) {
    const result = await runScript({ url: `https://client.app.coc.10086.cn${pathname}`, data: source });
    const output = decryptPayload(result.body);
    assert.deepEqual(output.rspBody[field], [], pathname);
    assert.equal(output.rspBody.keep, true, pathname);
  }

  const navigation = await runScript({
    url: 'https://h.app.coc.10086.cn/biz-orange/DH/navigation/getNavigationNewInfo',
    data: { rspBody: { classificationList: [{ bannerList: [1], keep: 'a' }, { bannerList: [2], keep: 'b' }] } },
  });
  const output = decryptPayload(navigation.body);
  assert.deepEqual(output.rspBody.classificationList.map((item) => item.bannerList), [[], []]);
  assert.deepEqual(output.rspBody.classificationList.map((item) => item.keep), ['a', 'b']);
});

test('supports the mode-1 envelope and mode-2 key, then passes failures through', async () => {
  const mode1 = await runScript({
    url: 'https://client.app.coc.10086.cn/biz-orange/DN/init/startInit',
    data: { rspBody: { startImgurl: 'ad' } },
    decryptMode: 1,
    encryptMode: 1,
  });
  assert.equal(decryptPayload(mode1.body, 1).rspBody.startImgurl, '');

  const mode2 = await runScript({
    url: 'https://client.app.coc.10086.cn/biz-orange/DN/init/startInit',
    data: { rspBody: { startImgurl: 'ad' } },
    decryptMode: 2,
    encryptMode: 2,
  });
  assert.equal(decryptPayload(mode2.body, 2).rspBody.startImgurl, '');

  assert.equal(JSON.stringify(await runScript({
    url: 'https://client.app.coc.10086.cn/biz-orange/DN/init/startInit',
    rawBody: 'invalid-ciphertext',
  })), '{}');
});
