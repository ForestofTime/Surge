// 起点 5.9.490 · 只修改展示数据，不改签到状态、阅读时长和业务返回码。
(function () {
  try {
    const url = $request.url;
    const match = /^https:\/\/magev6\.if\.qidian\.com\/argus\/api\/v[12]\/(checkin\/simpleinfo|dailyrecommend\/getdailyrecommend)(?:\?([^#]*))?$/.exec(url);
    if (!match) return $done({});
    const checkin = match[1] === 'checkin/simpleinfo';
    if (checkin) {
      const positions = (match[2] || '').split('&').filter(p => p.startsWith('position='));
      if (positions.length !== 1 || positions[0] !== 'position=bookshelf') return $done({});
    }

    const response = JSON.parse($response.body);
    const data = response.Data;
    if (![0, '0'].includes(response.Code) && ![0, '0'].includes(response.Result)) return $done({});
    if (!data || typeof data !== 'object' || Array.isArray(data)) return $done({});

    data.IsHidden = typeof data.IsHidden === 'boolean' ? true : 1;
    if (checkin) {
      for (const key of ['BtnType', 'BtnTypeV2']) {
        if (key in data) data[key] = 0;
      }
      for (const key of ['BtnTypeTxt', 'BtnTypeTxtV2', 'ActionUrl', 'BtnUnCheckInTxt',
        'BtnAlreadyCheckInTxt', 'BtnCheckInOverTxt', 'BtnMemberAutoCheckInTxt']) {
        if (key in data) data[key] = '';
      }
    } else {
      if (Array.isArray(data.Items)) data.Items = [];
      if ('BgInfo' in data) data.BgInfo = null;
      if ('Visible' in data) data.Visible = false;
    }
    return $done({ body: JSON.stringify(response) });
  } catch (_) {
    return $done({});
  }
})();
