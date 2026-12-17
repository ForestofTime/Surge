// 仅由本地 http-request 规则提供。与 JingdongSplashConfig 共用一个开关键。
(function () {
  const key = 'ForestofTime.JD.homeClean';
  const path = '/forestoftime-jd/settings';
  const origin = 'https://pro.m.jd.com';
  const headers = {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
    'Referrer-Policy': 'same-origin',
  };
  const respond = (status, body) => $done({ response: { status, headers, body } });
  try {
    if ($request.url.split('?')[0] !== origin + path) return $done({});
    const method = $request.method;
    let message = '此设置只保存在当前 Surge 设备上。';
    if (method === 'POST') {
      const h = $request.headers || {};
      const from = h.Origin || h.origin;
      if (from && from !== origin) return respond(403, '请从京东设置页操作。');
      const value = new Map([['save=1&home=1', '1'], ['save=1', '0'], ['home=default', 'default']]).get($request.body);
      if (!value) return respond(400, '设置无效，请返回重试。');
      if (!$persistentStore.write(value, key) || $persistentStore.read(key) !== value) {
        return respond(500, '保存失败，请返回重试。');
      }
      message = '已保存。请划掉京东后重新打开。';
    } else if (method !== 'GET') return respond(405, '不支持此操作。');
    const saved = $persistentStore.read(key);
    const on = saved === '1' || (saved !== '0' && typeof $argument === 'string' && $argument === 'true');
    return respond(200, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>去广告设置</title>
<style>
:root{color-scheme:light dark}body{font:16px/1.6 system-ui;margin:28px auto;padding:0 20px;max-width:520px}
h1{font-size:24px}label{display:flex;align-items:center;justify-content:space-between;font-weight:600}
input{width:46px;height:28px;appearance:none;border-radius:20px;background:#8888;cursor:pointer;margin:0}
input:before{content:"";display:block;background:white;border-radius:50%;width:22px;height:22px;margin:3px}
input:checked{background:#d62030}input:checked:before{transform:translateX(18px)}
button{font:inherit;width:100%;padding:10px;border:0;border-radius:12px;background:#ce1828;color:white}
p{font-size:14px;opacity:.8}button.reset{background:none;color:inherit}
</style></head><body><h1>去广告设置</h1>
<form method="post" action="${path}"><input type="hidden" name="save" value="1">
<label>首页精简<input type="checkbox" role="switch" name="home" value="1" ${on ? 'checked' : ''}></label>
<p>隐藏首页活动楼层、快捷图标和推广卡片，保留搜索和普通商品。关闭后恢复首页内容。</p>
<p>开屏、购物车和我的推荐清理，以及后台视频预下载拦截始终生效。</p>
<button>保存设置</button></form>
<form method="post" action="${path}"><button class="reset" name="home" value="default">恢复模块默认值</button></form>
<p role="status">${message}</p></body></html>`);
  } catch (_) {
    return respond(500, '无法访问本地设置。');
  }
})();
