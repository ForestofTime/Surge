// 起点 5.9.490 · 导读内容过滤。清空推荐后，客户端仍可能显示书架头部的默认文案。
(function () {
  try {
    if (!/^https:\/\/magev6\.if\.qidian\.com\/argus\/api\/v[12]\/dailyrecommend\/getdailyrecommend(?:\?[^#]*)?$/.test($request.url) ||
        $request.method !== 'GET' || Number($response.status) !== 200) return $done({});

    const response = JSON.parse($response.body);
    const codes = ['Code', 'Result'].filter(key => key in response);
    if (!codes.length || codes.some(key => ![0, '0'].includes(response[key]))) return $done({});
    const data = response.Data;
    if (!data || !Array.isArray(data.Items)) return $done({});

    data.Items = [];
    if ('BgInfo' in data) data.BgInfo = null;
    if ('Visible' in data) data.Visible = false;
    return $done({ body: JSON.stringify(response) });
  } catch (_) {
    return $done({});
  }
})();
