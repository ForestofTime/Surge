// 12.5.9 的首屏和追加批次共用 URL。只在请求阶段结束已观察到的追加批次。
(() => {
  const { method, url, headers, body } = $request;
  if (method !== 'POST' ||
      !/^https?:\/\/client\.app\.coc\.10086\.cn\/biz-orange\/DN\/homePage\/getTopAreaList\/?(?:\?.*)?$/.test(url)) {
    return $done({});
  }
  const header = name => {
    const key = Object.keys(headers || {}).find(k => k.toLowerCase() === name);
    return key && headers[key];
  };
  const size = header('content-length');
  if (!/^ChinaMobile\/12\.5\.9(?:\s|$)/i.test(header('user-agent')) ||
      String(header('x-qen')) !== '14' || (size != null && Number(size) !== 1068) ||
      typeof body !== 'string' || body.length !== 1068 || !/^[A-Za-z0-9+/]+=*$/.test(body)) {
    return $done({});
  }
  // 响应体大小随内容变化，不能用它判断是否为追加批次。
  return $done({ response: { status: 204, headers: { 'Cache-Control': 'no-store' } } });
})();
