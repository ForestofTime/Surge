const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
const mod = read('Module/JingdongAds.sgmodule');
const source = read('JS/JingdongHomeSwitch.js');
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
    home: data => JSON.parse(run({ url }, { body: JSON.stringify(data) }).body || JSON.stringify(data)),
    settings: (route, body, origin = 'https://pro.m.jd.com') =>
      run({ url: base + route, method: body ? 'POST' : 'GET', headers: { Origin: origin }, body }).response,
  };
}

test('add-on only handles settings and welcomeHome; all other requests stay with JDPure', () => {
  assert.deepEqual(mod.match(/^\[.+\]$/gm), ['[Script]']);
  assert.equal(rules.length, 2);
  assert.equal(mod.match(/script-path=.*\/JS\/JingdongHomeSwitch\.js\?v=33/g).length, 2);
  for (const fid of ['start', 'welcomeHome2', 'cart', 'basicConfig', 'myjdSetBusiness', 'personinfoBusiness', 'uniformRecommend6', 'uniformRecommend9c']) {
    assert.ok(rules.every(r => !r.pattern.test(url.replace('welcomeHome', fid))));
  }
  assert.ok(!rules.some(r => r.pattern.test(base + 'settingsExtra')));
  assert.ok(!rules.some(r => r.pattern.test(url.replace('.com/', '.com.example/'))));
});

test('one extra setting survives reload and resets to hidden', () => {
  const { settings, store } = client({ keep_wallet: 1, extra: 7 });
  const page = settings('settings').body;
  assert.equal(page.match(/type="checkbox"/g).length, 6);
  assert.match(page, /显示首页分类栏和快捷图标/);
  assert.match(page, /name="keep_wallet" value="1" checked/);
  assert.equal(settings('save', 'forest=33&keep_home_nav=1&keep_wallet=1').status, 200);
  assert.match(settings('settings').body, /name="keep_home_nav" value="1" checked/);
  assert.equal(JSON.parse(store.get('JDPure_settings')).extra, 7);
  assert.equal(settings('save', 'forest=33', 'https://example.org').status, 403);
  assert.equal(settings('save', 'invalid').status, 400);
  assert.equal(settings('reset', 'forest=33').status, 200);
  assert.equal(store.has('JDPure_settings'), false);
  assert.doesNotMatch(settings('settings').body, /name="keep_home_nav" value="1" checked/);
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
  assert.equal(settings('save', 'forest=33&top_keep_tejia=1&keep_home_nav=1').status, 200);
  const on = home(data);
  assert.deepEqual(on, { ...off, floorList: [data.floorList[0], data.floorList[1], data.floorList[2], data.floorList[5]] });
  assert.equal(settings('save', 'forest=33&top_keep_tejia=1').status, 200);
  assert.deepEqual(home(data), off);
});
