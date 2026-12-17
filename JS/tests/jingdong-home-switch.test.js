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
    home: (data, fid = 'welcomeHome') => JSON.parse(run({ url: url.replace('welcomeHome', fid) }, { body: JSON.stringify(data) }).body || JSON.stringify(data)),
    settings: (route, body, origin = 'https://pro.m.jd.com') =>
      run({ url: base + route, method: body ? 'POST' : 'GET', headers: { Origin: origin }, body }).response,
  };
}

test('one module handles settings, home, splash, cart and mine', () => {
  assert.equal(rules.length, 3);
  assert.equal(mod.split('script-path=https://raw.githubusercontent.com/ForestofTime/Surge/main/JS/JDPure.v23.home.js').length - 1, 3);
  for (const fid of ['start', 'welcomeHome', 'cart', 'basicConfig', 'myjdSetBusiness', 'personinfoBusiness', 'uniformRecommend6']) {
    assert.equal(rules.filter(r => r.pattern.test(url.replace('welcomeHome', fid))).length, 1);
  }
  const {home} = client();
  assert.deepEqual(home({ floors: [{ data: { nodes: [{functionId: 'tongyong'}] } }] }, 'myjdSetBusiness')
    .floors[0].data.nodes[0].jumpInfo.jumpUrl, base + 'settings');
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
