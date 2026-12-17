const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const scriptPath = path.resolve(__dirname, '../JingdongSplashConfig.js');

function run(body, url = 'https://api.m.jd.com/client.action?functionId=start', method = 'GET', requestBody) {
  const calls = [];
  vm.runInNewContext(fs.readFileSync(scriptPath, 'utf8'), {
    $request: { url, method, headers: {}, body: requestBody },
    $response: { body },
    $done: value => calls.push(value),
    console: { log() {} },
    atob: value => Buffer.from(value, 'base64').toString('binary'),
    btoa: value => Buffer.from(value, 'binary').toString('base64'),
    TextDecoder,
    TextEncoder,
  }, { filename: scriptPath });
  assert.equal(calls.length, 1, '$done must be called exactly once');
  return JSON.parse(JSON.stringify(calls[0]));
}

function cleared(input, expected, url, method, requestBody) {
  const result = run(JSON.stringify(input), url, method, requestBody);
  assert.equal(typeof result.body, 'string');
  assert.deepEqual(JSON.parse(result.body), expected);
}

test('empty-image startup responses also disable remaining splash presentation controls', () => {
  // Synthetic shape of 2026-11-03-094533.har; no account or material identifiers.
  const input = { images: [], code: '0', countdown: 1, showTimesDaily: 0,
    controlMaterials: 'null', layOut: {}, firework: 0, dynamicDisplay: 0,
    saoasaoSwitch: 1, saoasaoUrl: 'https://example.test/scan.png',
    callback: JSON.stringify({ adMaterialId: 'synthetic' }), isNewCarousel: 1,
    areaCode: '0', orderCounts: { receive: 4 } };
  const expected = { ...input, countdown: 0, saoasaoSwitch: 0,
    saoasaoUrl: '', callback: '', isNewCarousel: 0 };
  cleared(input, expected);
  const result = run(Buffer.from(JSON.stringify(input)).toString('base64'));
  assert.deepEqual(JSON.parse(Buffer.from(result.body, 'base64').toString()), expected);
  assert.deepEqual(run(JSON.stringify(expected)), {}, 'disabled response is idempotent');
  assert.deepEqual(run(JSON.stringify(input), 'https://api.m.jd.com/client.action?functionId=orderDetail'), {});
});

test('splash-only auxiliary material and layout fields are emptied without deleting business siblings', () => {
  const input = { data: { images: [], showTimesDaily: 0, countdown: '2',
    controlMaterials: JSON.stringify({ url: 'https://example.test/creative.json' }),
    layOut: { component: 'creative' }, dynamicDisplay: 1, firework: 1,
    untouched: { count: 7 } } };
  cleared(input, { data: { ...input.data, countdown: 0, controlMaterials: 'null',
    layOut: {}, dynamicDisplay: 0, firework: 0 } });
});

test('full-screen promotional XView packages are removed while business and small layers remain', () => {
  const full = { renderType: 6, renderData: { url: 'https://storage.360buyimg.com/xview/11/2026/rotating.zip' }, layout: { width: 750, height: 1334, screenWidth: 750, screenHeight: 1334 } };
  const ad = { ...full, name: '新人红包弹窗' };
  const business = { ...full, name: '支付安全提醒弹窗' };
  const small = { ...full, name: '优惠券横幅', layout: { ...full.layout, height: 80 } };
  const unknown = { ...full, name: '业务组件' };
  const input = { code: 0, data: { targets: [{ layers: [ad, business, small, unknown] }], orders: { receive: 4 } } };
  cleared(input, { ...input, data: { ...input.data, targets: [{ layers: [business, small, unknown] }] } }, 'https://api.m.jd.com/client.action?functionId=xview2Config');
});

test('xview campaign layers are removed across targets while unrelated layers remain', () => {
  const input = { code: 0, data: { targets: [
    { targetName: 'JDMainPageViewController', layers: [{ name: '多买多返-1', renderData: { keep: 1 } }, { name: '订单提示', order: 4 }], targetId: 34 },
    { targetName: 'MyJdHomeViewController', layers: [{ name: '多买多返-2' }, { name: '物流提醒' }], targetId: 90 },
    { targetName: 'FinalSearchListViewController', layers: [{ name: '多买多返' }, { name: '搜索入口' }] },
  ], untouched: { orderCount: 4 } }, message: '成功' };
  const expected = structuredClone(input);
  expected.data.targets[0].layers.shift(); expected.data.targets[1].layers.shift(); expected.data.targets[2].layers.shift();
  for (const [url, method, body] of [
    ['https://api.m.jd.com/client.action?functionId=xview2Config', 'GET', undefined],
    ['https://api.m.jd.com/client.action', 'POST', 'functionId=xview2Config&client=apple'],
  ]) cleared(input, expected, url, method, body);
  assert.deepEqual(run(JSON.stringify(input), 'https://api.m.jd.com/client.action?functionId=another'), {});
  assert.deepEqual(run(JSON.stringify({ data: { targets: [{ targetName: 'JDMainPageViewController', layers: [{ name: '物流提醒' }] }] } }), 'https://api.m.jd.com/client.action?functionId=xview2Config'), {});
});

test('known splash functions clear images and daily display count without altering sibling business fields', () => {
  for (const functionId of ['start', 'startup', 'queryMaterialAdverts']) {
    const input = { code: 0, images: [{ imageUrl: 'https://example.test/splash.jpg' }], showTimesDaily: 3, orders: { unpaid: 2 }, token: 'synthetic' };
    cleared(input, { ...input, images: [], showTimesDaily: 0 }, `https://api.m.jd.com/client.action?client=apple&functionId=${functionId}`);
  }
});

test('nested data splash configuration preserves response envelope and unrelated data fields', () => {
  const input = { code: '0', message: '成功', data: { images: [{ videoUrl: 'https://example.test/splash.mp4' }], showTimesDaily: '5', deviceLevel: 4, orderCounts: { receive: 6 } }, metadata: [1, 2] };
  cleared(input, { ...input, data: { ...input.data, images: [], showTimesDaily: 0 } });
});

test('root images are selected even when an unrelated data wrapper also exists', () => {
  const input = { images: [{ url: 'https://example.test/a.jpg' }], data: { deviceLevel: 5 }, showTimesDaily: 2 };
  cleared(input, { ...input, images: [], showTimesDaily: 0 });
});

test('known splash function allows images-only payload without inventing display-count fields', () => {
  const input = { images: ['legacy-image'], preserved: true };
  cleared(input, { ...input, images: [] });
});

test('Base64 JSON retains Base64 encoding and Chinese text after narrow mutation', () => {
  const input = { code: 0, data: { images: [{ imgUrl: 'https://example.test/a.jpg' }], showTimesDaily: 1, title: '京东订单：待收货' }, message: '成功😀' };
  const encoded = Buffer.from(JSON.stringify(input), 'utf8').toString('base64');
  const result = run(encoded);
  assert.equal(typeof result.body, 'string');
  assert.match(result.body, /^[A-Za-z0-9+/]*={0,2}$/);
  assert.deepEqual(JSON.parse(Buffer.from(result.body, 'base64').toString('utf8')), { ...input, data: { ...input.data, images: [], showTimesDaily: 0 } });
});

test('POST mixed entry without URL function requires the full splash structural signature', () => {
  for (const field of ['image', 'imageUrl', 'imgUrl', 'url', 'videoUrl']) {
    const input = { data: { images: [{ [field]: 'https://example.test/a' }], showTimesDaily: 2, orderCounts: { unpaid: 7 } }, code: 0 };
    cleared(input, { ...input, data: { ...input.data, images: [], showTimesDaily: 0 } }, 'https://api.m.jd.com/client.action', 'POST');
  }
  const input = { images: [], showTimesDaily: 5, preserved: true };
  cleared(input, { ...input, showTimesDaily: 0 }, 'https://api.m.jd.com/client.action', 'POST');
});

test('explicit unrelated URL function never mutates business images even with splash-like keys', () => {
  const input = { images: [{ imageUrl: 'https://example.test/product.jpg' }], showTimesDaily: 3, orders: { unpaid: 5 } };
  for (const functionId of ['uniformRecommend', 'personinfoBusiness', 'getPageConfig', 'basicConfig']) {
    assert.deepEqual(run(JSON.stringify(input), `https://api.m.jd.com/client.action?functionId=${functionId}`, 'POST'), {});
  }
});

test('basicConfig disables only existing socket-ahead and HTTPDNS settings', () => {
  const input = {
    code: '0',
    data: {
      JDMessage: { socketmonitor: { isSocketEstablishedAhead: '1', isSocketReport: 1, heartbeat: 30 }, unrelated: true },
      JDHttpToolKit: { httpdns: { httpdns: '1', ttl: 60 }, network: { retry: 3 } },
      orderCounts: { receive: 4 },
      images: [{ imageUrl: 'https://example.test/business.jpg' }],
      showTimesDaily: 3,
    },
  };
  const expected = {
    ...input,
    data: {
      ...input.data,
      JDMessage: { ...input.data.JDMessage, socketmonitor: { ...input.data.JDMessage.socketmonitor, isSocketEstablishedAhead: 0, isSocketReport: 0 } },
      JDHttpToolKit: { ...input.data.JDHttpToolKit, httpdns: { ...input.data.JDHttpToolKit.httpdns, httpdns: 0 } },
    },
  };
  for (const url of [
    'https://api.m.jd.com/client.action?functionId=basicConfig',
    'https://api.m.jd.com/client.action?client=apple&functionId=basicConfig',
  ]) cleared(input, expected, url);
  for (const requestBody of [
    'client=apple&functionId=basicConfig',
    JSON.stringify({ client: 'apple', functionId: 'basicConfig' }),
  ]) cleared(input, expected, 'https://api.m.jd.com/client.action', 'POST', requestBody);
});

test('basicConfig supports Base64 without altering the transport encoding', () => {
  const input = { data: { JDMessage: { socketmonitor: { isSocketReport: 1 } } }, message: '成功😀' };
  const result = run(Buffer.from(JSON.stringify(input)).toString('base64'), 'https://api.m.jd.com/client.action?functionId=basicConfig');
  assert.equal(typeof result.body, 'string');
  assert.deepEqual(JSON.parse(Buffer.from(result.body, 'base64').toString('utf8')), {
    ...input, data: { JDMessage: { socketmonitor: { isSocketReport: 0 } } },
  });
});

test('basicConfig never invents missing fields and leaves unknown or already-disabled configuration unchanged', () => {
  for (const input of [
    { data: { JDMessage: { socketmonitor: {} }, JDHttpToolKit: { httpdns: {} }, orderCounts: { receive: 4 } } },
    { data: { JDMessage: { socketmonitor: { isSocketReport: 0 } }, JDHttpToolKit: { httpdns: { httpdns: 0 } } } },
    { data: { JDMessage: [], JDHttpToolKit: { httpdns: null } } },
    { images: [{ imageUrl: 'https://example.test/business.jpg' }], showTimesDaily: 3 },
  ]) assert.deepEqual(run(JSON.stringify(input), 'https://api.m.jd.com/client.action?functionId=basicConfig'), {});
  const input = { data: { JDMessage: { socketmonitor: { isSocketReport: 1 } } } };
  cleared(input, { data: { JDMessage: { socketmonitor: { isSocketReport: 0 } } } }, 'https://api.m.jd.com/client.action?functionId=basicConfig');
});

test('explicit unrelated POST function never falls back to splash structural guessing', () => {
  const input = { images: [{ imageUrl: 'https://example.test/product.jpg' }], showTimesDaily: 3, orders: { unpaid: 5 } };
  for (const requestBody of [
    'functionId=uniformRecommend&client=apple',
    JSON.stringify({ functionId: 'personinfoBusiness' }),
    'functionId=basicConfiguration',
  ]) assert.deepEqual(run(JSON.stringify(input), 'https://api.m.jd.com/client.action', 'POST', requestBody), {});
});

test('basicConfig guards reject unrelated function identifiers, hosts and paths', () => {
  const input = JSON.stringify({ data: { JDMessage: { socketmonitor: { isSocketReport: 1 } } } });
  for (const url of [
    'https://api.m.jd.com/?functionId=basicConfigExtra',
    'https://api.m.jd.com/api/extra?functionId=basicConfig',
    'https://api.m.jd.com.evil.test/?functionId=basicConfig',
    'https://api.m.jd.com/other.action?functionId=basicConfig',
  ]) assert.deepEqual(run(input, url), {});
});

test('startup device-level payload remains untouched', () => {
  const input = { code: 0, message: '成功', data: { deviceLevel: 5 } };
  assert.deepEqual(run(JSON.stringify(input), 'https://api.m.jd.com/client.action?functionId=startup', 'POST'), {});
});

test('ambiguous mixed business payloads and GET requests pass through', () => {
  for (const input of [
    { images: [{ imageUrl: 'https://example.test/product.jpg' }] },
    { images: ['https://example.test/a.jpg'], showTimesDaily: 2 },
    { images: [{ goodsId: 123 }], showTimesDaily: 2 },
    { images: [{ url: 'https://example.test/a.jpg' }, null], showTimesDaily: 2 },
    { images: {}, showTimesDaily: 2 },
    { data: { images: [{ url: 'https://example.test/a.jpg' }] }, showTimesDaily: 2 },
  ]) {
    assert.deepEqual(run(JSON.stringify(input), 'https://api.m.jd.com/client.action', 'POST'), {});
  }
  assert.deepEqual(run(JSON.stringify({ images: [{ url: 'https://example.test/a.jpg' }], showTimesDaily: 2 }), 'https://api.m.jd.com/client.action', 'GET'), {});
});

test('host and endpoint checks protect other domains and similar paths', () => {
  const body = JSON.stringify({ images: [{ url: 'https://example.test/a.jpg' }], showTimesDaily: 1 });
  for (const url of [
    'https://api.m.jd.com.evil.test/client.action?functionId=start',
    'https://example.test/client.action?functionId=start',
    'https://api.m.jd.com/client.action/extra?functionId=start',
    'https://api.m.jd.com/other.action?functionId=start',
  ]) assert.deepEqual(run(body, url), {});
});

test('malformed JSON, invalid Base64, and nonobject responses fail open', () => {
  for (const body of ['', '{broken', '%%%notbase64', 'eyJpbWFnZXMiOltdfQ==garbage', 'null', '[]', '42', Buffer.from('{broken').toString('base64')]) {
    assert.deepEqual(run(body), {}, body);
  }
});

test('non-array images in known endpoint do not erase fields or disable business displays', () => {
  for (const images of [null, {}, 'https://example.test/a.jpg', 1]) {
    assert.deepEqual(run(JSON.stringify({ images, showTimesDaily: 5, orders: { receive: 2 } })), {});
  }
});
