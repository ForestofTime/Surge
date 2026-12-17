// JDPure v22 / JS v23 的独立首页补丁，沿用原版的设置键和首页频道缓存。
// https://github.com/Hey-sayiwanna/Surge-Modules/tree/22c8c8e927752912fd85ab953fb3a00776eab769
(function () {
  const key = 'JDPure_settings';
  const fields = [
    ['top_keep_tejia', '首页顶栏保留「特价」', 1],
    ['top_keep_new', '首页顶栏保留「新品」', 0],
    ['keep_home_nav', '显示首页分类栏和快捷图标', 0],
    ['keep_wallet', '我的页面保留钱包', 0],
    ['ms_keep_ziti', '秒送保留顶部两排按钮', 0],
    ['ms_keep_butie', '秒送保留超级补贴', 0],
  ];
  const request = typeof $response === 'undefined';
  function reply(status, body) {
    return $done({ response: { status, body, headers: {
      'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
    } } });
  }

  function settings(values) {
    const path = $request.url.split('?')[0];
    const base = 'https://pro.m.jd.com/jdpure/';
    let message = '首页分类栏和快捷图标指搜索框下的两排入口。';
    if (path === base + 'save' || path === base + 'reset') {
      const h = $request.headers || {};
      const from = h.Origin || h.origin;
      if ($request.method !== 'POST' || (from && from !== 'https://pro.m.jd.com')) return reply(403, '请从京东设置页操作');
      const form = String($request.body || '').split('&');
      if (!form.includes('forest=33')) return reply(400, '请重新打开去广告设置');
      const reset = path === base + 'reset';
      for (const [name] of fields) values[name] = Number(form.includes(name + '=1'));
      const raw = reset ? null : JSON.stringify(values);
      if (!$persistentStore.write(raw, key) || ($persistentStore.read(key) || null) !== raw) {
        return reply(500, '未能保存，请返回重试');
      }
      if (reset) values = {};
      message = '已保存，请划掉京东再打开。';
    } else if (path !== base + 'settings') return $done({});
    const rows = fields.map(([name, label, fallback]) => {
      const checked = Number(name in values ? values[name] : fallback) ? 'checked' : '';
      return '<label>' + label + '<input type="checkbox" role="switch" name="' + name + '" value="1" ' + checked + '></label>';
    }).join('');
    return reply(200, `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>去广告设置</title>
<style>
:root{color-scheme:light dark}body{font:16px system-ui;margin:24px auto;max-width:520px;padding:0 16px}
label{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:15px 0;border-bottom:1px solid #8883}
input[type=checkbox]{appearance:none;width:48px;height:28px;flex:none;border-radius:16px;background:#8886}
input:before{content:"";display:block;margin:3px;width:22px;height:22px;border-radius:50%;background:white}
input:checked{background:#24af57}input:checked:before{transform:translateX(20px)}
p{font-size:14px;line-height:1.6;opacity:.8}footer{display:flex;gap:12px}
button{font:inherit;flex:1;border:0;border-radius:12px;padding:12px;background:#8882}
button:last-child{background:#d62134;color:white}
</style><form method="post" action="/jdpure/save"><input type="hidden" name="forest" value="33">
${rows}<p role="status">${message}</p><footer><button formaction="/jdpure/reset">恢复默认</button>
<button>保存</button></footer></form></html>`);
  }

  function isPromotion(floor) {
    if ([floor.adFlag, floor.isAd].some(v => v === true || v === 1 || v === '1')) return true;
    if (floor.adSource || floor.adInfo || floor.advertInfo || floor.ad_info) return true;
    if (typeof floor.clickUrl === 'string' && /(?:\b(?:jzt|img-x|c-nfa|cm|bdsp|bdsp-x|dsp-x)\.jd\.com|ad\.3\.cn)/i.test(floor.clickUrl)) return true;
    const id = floor.templateId || floor.mId || floor.refId || floor.floorType || floor.moduleId;
    return /^recommend_(?:ad_\w+|surveyProfile|surveyPositive|JDUR_interactive)$/i.test(id);
  }

  function home(data, values) {
    const tabs = data.multipleTabs && data.multipleTabs.content;
    if (tabs && Array.isArray(tabs.data)) {
      const visible = ['首页', '秒送'];
      if (!('top_keep_tejia' in values) || Number(values.top_keep_tejia)) visible.push('特价');
      if (Number(values.top_keep_new)) visible.push('新品');
      const selected = tabs.data.filter(tab => {
        if (!tab) return false;
        const label = String(tab.tabName || '').trim();
        if (label === '特价' && typeof tab.url === 'string') {
          const channel = /[?&]babelChannel=(\w+)/.exec(tab.url);
          if (channel && $persistentStore.read('JDPure_tejia_channel') !== channel[1]) {
            $persistentStore.write(channel[1], 'JDPure_tejia_channel');
          }
        }
        return String(tab.tabType) === '0' || visible.includes(label);
      });
      if (selected.length) tabs.data = selected;
      for (const tab of tabs.data) {
        if (tab && ['新品', '特价'].includes(tab.tabName) && typeof tab.url === 'string') {
          tab.url = tab.url.replace(/([?&])mTabId=[^&#]*&?/, '$1').replace(/[?&]$/, '');
        }
      }
    }
    for (const field of ['calender', 'searchIcon', 'promotionTabs', 'skinConfig', 'topBgImgBig', 'pullDownFloor', 'floatLayer']) delete data[field];
    for (const field of ['futureFloorList', 'webViewFloorList']) if (Array.isArray(data[field])) data[field] = [];
    if (!Array.isArray(data.floorList)) return;
    const nav = new Set(['categoryTab', 'category', 'subTab', 'navTab', 'topTab', 'headTab', 'multiTab', 'dynamicIcon', 'appcenter', 'kingkong']);
    const blocked = new Set(['hybrid', 'float', 'bottomXview', 'xview', 'ruleFloat', 'popWindow', 'photoCeiling', 'searchIcon', 'topRotate', 'tabBarAtmosphere']);
    data.floorList = data.floorList.filter(f => f && !blocked.has(f.type) && !isPromotion(f) &&
      (!nav.has(f.type) || Number(values.keep_home_nav) === 1));
  }

  try {
    const values = JSON.parse($persistentStore.read(key) || '{}');
    if (request) return settings(values);
    const body = $response.body;
    if (typeof body !== 'string' || !/^\s*\{/.test(body)) return $done({});
    const data = JSON.parse(body);
    const before = JSON.stringify(data);
    home(data, values);
    const after = JSON.stringify(data);
    return $done(before === after ? {} : { body: after });
  } catch (_) {
    return request ? reply(500, '无法访问本地设置') : $done({});
  }
})();
