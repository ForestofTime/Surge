// 历史 v32 测试使用冻结配置，现行首页补丁独立回归。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.resolve(__dirname, '../..', name), 'utf8');
const mod = read('JS/tests/fixtures/jingdong-v32.conf');
const scripts = [...mod.matchAll(/type=(http-\w+), pattern=(.+?), script-path=[^,]+\/JS\/(\w+\.js)\?/g)]
  .map(([, type, regex, file]) => ({ type, re: new RegExp(regex), file }));
const headers = [...mod.matchAll(/^(\S+) header-del (\S+)$/gm)];
const api = 'https://api.m.jd.com/client.action?functionId=';
const settings = 'https://pro.m.jd.com/forestoftime-jd/settings';
function device() {
  const values = new Map();
  const store = { read: k => values.get(k), write: (v, k) => !!values.set(k, v) };
  function run(request, response, arg = 'false') {
    const type = response ? 'http-response' : 'http-request';
    const matched = scripts.filter(s => s.type === type && s.re.test(request.url));
    assert.equal(matched.length, 1, request.url);
    const calls = [];
    vm.runInNewContext(read('JS/' + matched[0].file), {
      $request: request, $response: response, $argument: arg, $persistentStore: store,
      $done: value => calls.push(value),
    });
    assert.equal(calls.length, 1);
    return JSON.parse(JSON.stringify(calls[0]));
  }
  function page(fid, input, arg) {
    const out = run({ url: api + fid }, { status: 200, body: JSON.stringify(input) }, arg);
    return out.body ? JSON.parse(out.body) : input;
  }
  function form(body, arg, origin = 'https://pro.m.jd.com') {
    return run({ url: settings, method: body ? 'POST' : 'GET', headers: { Origin: origin }, body }, null, arg).response;
  }
  return { run, page, form, store };
}

test('both gateway rewrites and response dispatch exclude unrelated business APIs', () => {
  assert.deepEqual(headers.map(h => h[2]), ['j-e-c', 'j-e-h', 'available-dictionary']);
  const { run } = device();
  for (const host of ['api.m.jd.com', 'beta-api.m.jd.com', 'api-ai.jd.com', 'color.jddj.com']) {
    for (const endpoint of ['client.action', 'api', '']) {
      const url = 'https://' + host + '/' + endpoint + '?a=1&functionId=start&b=2';
      assert.ok(headers.every(h => new RegExp(h[1]).test(url)));
      const body = JSON.stringify({ data: [1], showTimesDaily: 2, countdown: 3, keep: true });
      assert.deepEqual(JSON.parse(run({ url }, { body }).body), { data: [], showTimesDaily: 0, countdown: 0, keep: true });
      assert.deepEqual(run({ url }, { body, status: 403 }), {});
    }
  }
  for (const url of ['cartExtra', 'uniformRecommend38', 'uniformRecommend93', 'search', 'login', 'orderDetail', 'wareBusiness'].map(x => api + x)
    .concat([api.replace('api.m.jd.com', 'api.m.jd.com.example') + 'start', settings + 'Extra'])) {
    assert.ok(!scripts.some(s => s.re.test(url)), url);
    assert.ok(!headers.some(h => new RegExp(h[1]).test(url)), url);
  }
});

test('startup config disables private routes and preload without changing login or payment', () => {
  const { page } = device();
  const data = {
    JDCronet: { enc_switch: 1, enc_businessTask: [1], other: 9 },
    JDHttpToolKit: { httpdns: { dnsvip: 'cached' }, dnsvipV6: { dnsvip_v6: 'cached' } },
    JDXView: { xviewLaunchReqOptA2: { close: 0 } },
    JDMyJd: { recommendPreloadSwitchV15110: { value: '1' } },
    JDFoundationConfig: { NetworkConfig: { encryptTransmission: '1' } },
  };
  assert.deepEqual(page('basicConfig', { data }).data, {
    ...data, JDCronet: { other: 9 }, JDHttpToolKit: { httpdns: { dnsvip: '' }, dnsvipV6: { dnsvip_v6: '' } },
    JDXView: { xviewLaunchReqOptA2: { close: 1 } }, JDMyJd: { recommendPreloadSwitchV15110: { value: '0' } },
  });
});

test('settings entry is idempotent; saving, disabling and resetting control home only', () => {
  const { page, form, store } = device();
  const general = { functionId: 'tongyong', icon: 'test' };
  const menu = page('myjdSetBusiness', { floors: [{ data: { nodes: [general] } }] });
  const nodes = menu.floors[0].data.nodes;
  assert.equal(nodes[0].jumpInfo.jumpUrl, settings);
  assert.deepEqual(nodes[1], general);
  assert.deepEqual(page('myjdSetBusiness', menu), menu);
  const home = { floorList: [{ type: 'dynamicIcon' }, { type: 'search' }], futureFloorList: [1] };
  const feed = { wareInfoList: [{ isAd: 1 }, { sku: 'normal' }] };
  assert.deepEqual(page('welcomeHome', home), { ...home, futureFloorList: [] });
  assert.deepEqual(page('uniformRecommend9c', feed), feed);
  assert.doesNotMatch(form().body, /value="1" checked/);
  assert.match(form('save=1&home=1').body, /value="1" checked/);
  assert.deepEqual(page('welcomeHome', home).floorList, [{ type: 'search' }]);
  assert.deepEqual(page('uniformRecommend9c', feed).wareInfoList, [{ sku: 'normal' }]);
  assert.equal(form('save=1', 'true', 'https://example.test').status, 403);
  assert.equal(form('bad').status, 400);
  assert.equal(form('save=1').status, 200);
  assert.deepEqual(page('uniformRecommend9', feed, 'true'), feed);
  assert.equal(form('home=default').status, 200);
  assert.deepEqual(page('uniformRecommend9', feed, 'true').wareInfoList, [{ sku: 'normal' }]);
  store.write = () => false;
  assert.equal(form('save=1').status, 500);
});

test('cart and mine remove recommendation slots independently of the home preference', () => {
  const { page } = device();
  const cart = { cartInfo: { items: [1], isShieldBottomRecommFlag: false }, coupon: { couponId: 2 }, emptyCartRecommendFloor: [1] };
  const wallet = { mId: 'walletFloor', data: { tnData: { walletList: [1] } } };
  const orders = { mId: 'order', data: { tnData: { orders: [1], bigSaleFloor: [2] } } };
  for (const arg of ['true', 'false']) {
    assert.deepEqual(page('cart', cart, arg), { cartInfo: { items: [1], isShieldBottomRecommFlag: true }, coupon: cart.coupon });
    assert.deepEqual(page('uniformRecommend6', { wareInfoList: [1], hasNext: true, title: 'promo' }, arg),
      { wareInfoList: [], hasNext: false, title: '' });
    const mine = page('personinfoBusiness', { floors: [wallet, { refId: 'recommendFloorTN' }, orders],
      others: { floors: [{ mId: 'recommendfloor' }] } }, arg);
    assert.deepEqual(mine, { floors: [wallet, { mId: 'order', data: { tnData: { orders: [1] } } }], others: { floors: [] } });
  }
});
