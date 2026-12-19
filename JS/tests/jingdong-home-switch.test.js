const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
const mod = read('Module/JingdongAds.sgmodule');
const source = read('JS/JDPure.v23.home.js');
const rules = [...mod.matchAll(/type=(http-\w+),pattern=(.*?),requires-body/g)]
  .map(m => ({ type: m[1], pattern: new RegExp(m[2]) }));
const url = 'https://api.m.jd.com/client.action?functionId=welcomeHome';
const base = 'https://pro.m.jd.com/jdpure/';

function client(initial = {}) {
  const store = new Map([['JDPure_settings', JSON.stringify(initial)]]);
  function run(request, response) {
    const type = response ? 'http-response' : 'http-request';
    assert.equal(rules.filter(r => r.type === type && r.pattern.test(request.url)).length, 1);
    const calls = [];
    vm.runInNewContext(source, {
      $request: request, $response: response, $done: result => calls.push(result),
      $persistentStore: {
        read: k => store.get(k) ?? null,
        write: (v, k) => { if (v == null) store.delete(k); else store.set(k, v); return true; },
      },
    });
    assert.equal(calls.length, 1);
    return JSON.parse(JSON.stringify(calls[0]));
  }
  return {
    store,
    request: request => run(request),
    home: (data, fid = 'welcomeHome') => JSON.parse(run({ url: url.replace('welcomeHome', fid) }, { body: JSON.stringify(data) }).body || JSON.stringify(data)),
    settings: (route, body, origin = 'https://pro.m.jd.com') =>
      run({ url: base + route, method: body ? 'POST' : 'GET', headers: { Origin: origin }, body }).response,
  };
}

test('one module handles settings, home, splash, cart and mine', () => {
  assert.equal(rules.length, 4);
  assert.equal(mod.split('script-path=https://raw.githubusercontent.com/ForestofTime/Surge/main/JS/JDPure.v23.home.js').length - 1, 4);
  for (const fid of ['start', 'welcomeHome', 'cart', 'basicConfig', 'myjdSetBusiness', 'personinfoBusiness', 'uniformRecommend6']) {
    assert.equal(rules.filter(r => r.pattern.test(url.replace('welcomeHome', fid))).length, 1);
  }
  const {home} = client();
  assert.deepEqual(home({ floors: [{ data: { nodes: [{functionId: 'tongyong'}] } }] }, 'myjdSetBusiness')
    .floors[0].data.nodes[0].jumpInfo.jumpUrl, base + 'settings');
});

test('order recommendation requests: list, pagination and detail only', () => {
  const {request, home} = client();
  const endpoint = url.replace('welcomeHome', 'uniformRecommend');
  const post = (body, method = 'POST') => request({url: endpoint, method, body});
  const form = (clientPageId, source, page = 1) =>
    'client=apple&body=' + encodeURIComponent(JSON.stringify({clientPageId, source, page})) + '&v=1';
  for (const [id, source, page] of [['OrderCenter_List',27,1], ['OrderCenter_List',27,2],
    ['OrderCenter_Detail_New',3,1], ['OrderCenter_Follow',4,1], ['OrderCenter_Follow',4,2]]) {
    const {response} = post(form(id, source, page));
    assert.equal(response.status, 200);
    assert.deepEqual(JSON.parse(response.body), {code:'0', tabId:-1, wareInfoList:[], hasNext:false});
  }
  for (const body of [form('OrderCenter_List',3), form('OrderCenter_Detail_New',27), form('Other',27),
    form('OrderCenter_Follow',3), form('Other',4), form('Other',3), form('Other',38),
    'body=%XX', '', undefined]) assert.deepEqual(post(body), {});
  assert.deepEqual(post(form('OrderCenter_List',27), 'GET'), {});
  for (const fid of ['newUserAllOrderList','myOrderInfo','uniformRecommend38','uniformRecommend6']) {
    assert.ok(!rules.some(r => r.type === 'http-request' && r.pattern.test(url.replace('welcomeHome',fid))));
  }
  const feed = {code:'0',wareInfoList:[{wareId:1}],hasNext:true};
  assert.deepEqual(home(feed,'uniformRecommend'),feed);
  assert.deepEqual(home(feed,'uniformRecommend6').wareInfoList,[]);
});

test('order filters suppress their own recommendations without intercepting order data', () => {
  const {request} = client();
  const post = (clientPageId, source, page) => request({
    url: url.replace('welcomeHome', 'uniformRecommend'), method: 'POST',
    body: 'body=' + encodeURIComponent(JSON.stringify({clientPageId, source, page}))
  });
  for (const source of [27, 28, 29, 30, 31, 165]) {
    for (const page of [1, 2]) {
      const {response} = post('OrderCenter_List', source, page);
      assert.equal(response.status, 200);
      assert.deepEqual(JSON.parse(response.body), {code:'0', tabId:-1, wareInfoList:[], hasNext:false,
        ...(source === 165 ? {tabs:[]} : {})});
      assert.deepEqual(post('Other', source, page), {});
    }
  }
  for (const source of [32, 38, 164, 166]) assert.deepEqual(post('OrderCenter_List', source, 1), {});
  for (const fid of ['wait4Delivery', 'waitForUse', 'wait4Payment', 'getAiPoweredServiceInfo',
    'canceledOrderList', 'wait4EvaluateNew', 'userCompletedOrderList']) {
    assert.ok(!rules.some(r => r.type === 'http-request' && r.pattern.test(url.replace('welcomeHome', fid))));
  }
});

test('tracking keeps progress, courier and real package links; removes only express promo', () => {
  const {home} = client();
  const promo = {url:'https://kd.jd.com/express/?test=1', text:'优惠待使用 寄件最高立减10元'};
  const page = allPackages => ({code:'0', floors:[{mId:'deliveryMan'}, {mId:'orderTrackList',
    data:{orderMessageList:[{status:'已签收'}],carrierInfos:[1],...allPackages && {allPackages}}}]});
  assert.deepEqual(home(page(promo),'orderTrackBusiness'),page());
  for (const link of [{...promo,text:'查看全部包裹'}, {...promo,url:'https://example.org/express/'}]) {
    assert.deepEqual(home(page(link),'orderTrackBusiness'),page(link));
  }
  assert.deepEqual(home(page(promo),'deliverLayer'),page(promo));
});

test('six options, save and reset share the original JDPure store', () => {
  const {settings,store} = client({keep_wallet: 1});
  const page = () => JSON.parse(settings('settings').body.match(/var D=(.+?);var V=/)[1]);
  assert.equal(page().items.length, 6);
  assert.equal(page().cur.keep_home_nav, 0);
  const data = {...page().cur, keep_home_nav: 1};
  assert.equal(settings('save', JSON.stringify(data)).status, 200);
  assert.equal(page().cur.keep_home_nav, 1);
  assert.equal(page().cur.keep_wallet, 1);
  assert.equal(settings('reset').status, 200);
  assert.equal(store.has('JDPure_settings'), false);
  assert.equal(page().cur.keep_home_nav, 0);
});

test('only the two navigation rows return; tabs, ordinary items and ad handling do not change', () => {
  const { home, settings, store } = client();
  const tabs = [{ tabName: '首页' }, { tabName: '秒送' }, { tabName: '新品' }, { tabName: '特价', url: '?babelChannel=sample&mTabId=1' }];
  const data = { multipleTabs: { content: { data: tabs } }, promotionTabs: [1], futureFloorList: [1],
    floorList: [{ type: 'search' }, { type: 'categoryTab' }, { type: 'dynamicIcon' },
      { type: 'hybrid' }, { type: 'popWindow' }, { type: 'feeds' }, { type: 'feeds', isAd: 1 }] };
  const off = home(data);
  assert.deepEqual(off.floorList.map(f => f.type), ['search', 'feeds']);
  assert.deepEqual(off.multipleTabs.content.data.map(t => t.tabName), ['首页', '秒送', '特价']);
  assert.equal(store.get('JDPure_tejia_channel'), 'sample');
  assert.equal(settings('save', '{"top_keep_tejia":1,"keep_home_nav":1}').status, 200);
  const on = home(data);
  assert.deepEqual(on, { ...off, floorList: [data.floorList[0], data.floorList[1], data.floorList[2], data.floorList[5]] });
  assert.equal(settings('save', '{"top_keep_tejia":1,"keep_home_nav":0}').status, 200);
  assert.deepEqual(home(data), off);
});
