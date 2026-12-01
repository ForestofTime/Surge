const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const modulePath = path.resolve(__dirname, '../../Module/PinduoduoNative.sgmodule');
const titanPath = path.resolve(__dirname, '../../Module/PinduoduoTitanExperiment.sgmodule');
const obsoleteScriptPath = path.resolve(__dirname, '../PinduoduoNative.js');
const subsidyScriptPath = path.resolve(__dirname, '../PinduoduoSubsidy.js');
const readmePath = path.resolve(__dirname, '../../README.md');
const harDir = process.env.SURGE_HAR_DIR || '/Users/USER/Library/Mobile Documents/com~apple~CloudDocs/文档';
const fullMetaHarPath =
  path.join(harDir, '2026-08-13-100425.har');
const latestV6HarPath =
  path.join(harDir, '2026-08-13-111547.har');
const latestChatHarPath =
  path.join(harDir, '2026-08-13-122121.har');
const latestPersonalHarPath =
  path.join(harDir, '2026-08-13-140744.har');
const latestV9RegressionHarPath =
  path.join(harDir, '2026-08-13-143611.har');
const latestV10RegressionHarPath =
  path.join(harDir, '2026-08-13-145210.har');
const latestV11RegressionHarPath =
  path.join(harDir, '2026-08-13-150719.har');
const latestV12DetailRegressionHarPath =
  path.join(harDir, '2026-08-20-142431.har');
const latestChatPersonalRegressionHarPath =
  path.join(harDir, '2026-08-23-153700.har');
const latestV15ChatRegressionHarPath =
  path.join(harDir, '2026-09-03-150308.har');
const latestV15PersonalRegressionHarPath =
  path.join(harDir, '2026-09-03-150410.har');
const latestV16BusinessRegressionHarPath =
  path.join(harDir, '2026-09-08-155713.har');
const latestV17OrderBadgeRegressionHarPath =
  path.join(harDir, '2026-09-08-161410.har');
const latestV18ChatPersonalRegressionHarPath =
  path.join(harDir, '2026-09-09-223414.har');
const latestV19ChatPersonalRegressionHarPath =
  path.join(harDir, '2026-09-18-113046.har');
const latestV20SplashRegressionHarPath =
  path.join(harDir, '2026-09-27-200913.har');
const latestV21HostRotationHarPath =
  path.join(harDir, '2026-09-28-135435.har');
const latestV22ChatPersonalRegressionHarPath =
  path.join(harDir, '2026-09-29-113848.har');
const latestV23BusinessRegressionHarPath =
  path.join(harDir, '2026-09-29-115526.har');
const moduleText = fs.readFileSync(modulePath, 'utf8');
const readmeText = fs.readFileSync(readmePath, 'utf8');

function section(name, nextName) {
  const start = `[${name}]\n`;
  const end = `\n[${nextName}]`;
  assert.ok(moduleText.includes(start), `missing [${name}]`);
  return moduleText.split(start, 2)[1].split(end, 1)[0].trim() + '\n';
}

function mapLocalMatches(url) {
  return section('Map Local', 'MITM').split('\n').filter((line) => line.startsWith('^'))
    .filter((line) => new RegExp(line.split(/\s/, 1)[0]).test(url));
}

test('community aliases and versions match only dedicated promotion paths', () => {
  for (const host of ['api.pinduoduo.com', 'api.yangkeduo.com']) {
    for (const endpoint of [
      '/api/cappuccino/splash', '/api/caterham/v3/query/new_chat_group',
      '/api/caterham/v4/query/personal', '/api/caterham/v12/query/new_chat_group',
      '/api/zaire_biz/chat/resource/get_list_data', '/api/alexa/goods/back_up',
    ]) {
      for (const suffix of ['', '?scene=test']) {
        const matches = mapLocalMatches(`https://${host}${endpoint}${suffix}`);
        assert.equal(matches.length, 1, `${host}${endpoint}${suffix}`);
        assert.match(matches[0], /data="\{\}" status-code=200 header="Content-Type:application\/json"/);
      }
    }
  }

  for (const endpoint of [
    '/api/cappuccino/splash_config', '/api/caterham/v4/query/personal_order',
    '/api/caterham/v4/query/new_chat_group/config', '/api/caterham/v4/query/likes',
    '/api/zaire_biz/chat/resource/get_list_data_v2', '/api/alexa/goods/back_up_detail',
    '/api/alexa/cells/hub/v3', '/api/alexa/homepage/hub', '/api/alexa/homepage/hub/refresh',
    '/api/philo/personal/hub', '/api/philo/personal/center/tab',
    '/api/rainbow/message/sync', '/api/winnie/user/unread/msg/num',
    '/api/aristotle/query_order_list_tabs_element', '/api/oak/integration/render',
    '/search', '/order/100-200/shipping',
  ]) {
    assert.deepEqual(mapLocalMatches(`https://api.pinduoduo.com${endpoint}?x=1`), [], endpoint);
  }
  assert.deepEqual(mapLocalMatches('https://api.pinduoduo.com.example/api/cappuccino/splash'), []);
});

test('keeps the native module identity and publishes v24 metadata', () => {
  assert.match(moduleText, /^#!name=拼多多去广告（QingRex 原生兼容）$/m);
  assert.match(moduleText, /^#!desc=.*保留首页商品、订单角标及业务功能。v24$/m);
});

test('popup rewrite empties the top-level promotional list and preserves other fields', {
  skip: spawnSync('jq', ['--version'], { stdio: 'ignore' }).status !== 0,
}, () => {
  const rule = section('Body Rewrite', 'Map Local').split('\n').find((line) => line.includes('flow\\/'));
  assert.ok(rule);
  const [, regex, program] = rule.match(/^http-response-jq (\S+) '(.+)'$/);
  const pattern = new RegExp(regex);
  assert.equal(pattern.test('https://api.yangkeduo.com/api/flow/hungary/window/global/app_popup?x=1'), true);
  assert.equal(pattern.test('https://api.pinduoduo.com/api/alexa/homepage/hub?x=1'), false);
  assert.equal(pattern.test('https://api.pinduoduo.com/api/flow/hungary/window/global/service'), false);

  const fixtures = [
    [{ success: true, list: [{ id: 'promo' }], extra: { list: ['keep'] } },
      { success: true, list: [], extra: { list: ['keep'] } }],
    [{ success: true, list: { code: 1 } }, { success: true, list: { code: 1 } }],
    [{ success: true }, { success: true }],
    [[{ list: ['keep'] }], [{ list: ['keep'] }]],
  ];
  for (const [original, expected] of fixtures) {
    const run = spawnSync('jq', ['-c', program], { input: JSON.stringify(original), encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(JSON.parse(run.stdout), expected);
  }
});

test('keeps long-connection experiments out of the default module', () => {
  const experiment = fs.readFileSync(titanPath, 'utf8');
  assert.doesNotMatch(moduleText, /titan-mt|36\.152\.46\.|81\.69\.105\.47|PinduoduoTitanExperiment/);
  assert.match(experiment, /^DOMAIN,titan-mt\.pinduoduo\.com,REJECT-NO-DROP,/m);
  const rules = experiment.split('\n').filter((line) => line.startsWith('AND,'));
  assert.deepEqual(rules.map((line) => [...line.matchAll(/IP-CIDR,[\d.]+\/32,no-resolve/g)].length), [16, 1, 3]);
  assert.ok(rules.every((line) => line.includes('(HOSTNAME-TYPE,IPv4)') && line.includes('(PROTOCOL,TCP)')));
  assert.match(rules[1], /36\.152\.46\.3\/32,no-resolve\),\(DEST-PORT,443\)/);
  assert.match(rules[2], /\(DEST-PORT,80\).*36\.152\.46\.13\/32,no-resolve/);
  assert.doesNotMatch(experiment, /^\[(Body Rewrite|Map Local|MITM|Script|General)\]$/m);
});

test('v15 covers both Pinduoduo API hostnames after the 8.23 chat and personal regression', {
  skip: !fs.existsSync(latestV15ChatRegressionHarPath) ||
    !fs.existsSync(latestV15PersonalRegressionHarPath),
}, () => {
  for (const harPath of [latestV15ChatRegressionHarPath, latestV15PersonalRegressionHarPath]) {
    const har = JSON.parse(fs.readFileSync(harPath, 'utf8'));
    const appRequests = har.log.entries.filter((entry) =>
      entry.request.headers?.some(({ name, value }) =>
        name.toLowerCase() === 'user-agent' &&
        value.includes('BundleID/com.xunmeng.pinduoduo AppVersion/8.23.0')
      )
    );
    assert.ok(appRequests.length > 0, `${path.basename(harPath)} must contain Pinduoduo 8.23 traffic`);

    const mappedAdResponses = har.log.entries.filter((entry) =>
      [
        '/api/zaire_biz/chat/resource/get_list_data',
        '/api/caterham/v3/query/new_chat_group',
        '/api/alexa/goods/back_up',
      ].includes(new URL(entry.request.url).pathname) &&
      entry.response?.content?.text === '{}'
    );
    assert.ok(mappedAdResponses.length > 0);
    assert.ok(mappedAdResponses.every((entry) =>
      String(entry.comment).includes('Matched map local rule')
    ));

    const visibleJsonBodies = har.log.entries
      .map((entry) => entry.response?.content?.text)
      .filter((text) => {
        if (typeof text !== 'string') return false;
        try {
          JSON.parse(text);
          return true;
        } catch {
          return false;
        }
      });
    const productImages = har.log.entries.filter((entry) =>
      /\/(?:mms-(?:goods|material)-image|promo\/goods|aid-image)\//
        .test(new URL(entry.request.url).pathname)
    );
    assert.ok(productImages.length > 0);
    assert.ok(productImages.some((entry) => {
      const imageName = new URL(entry.request.url).pathname.split('/').pop();
      return !visibleJsonBodies.some((body) => body.includes(imageName));
    }), '8.23 still downloads recommendation images without a visible JSON source');
  }

  for (const endpoint of [
    '/api/zaire_biz/chat/resource/get_list_data',
    '/api/caterham/v3/query/new_chat_group',
    '/api/alexa/goods/back_up',
    '/api/caterham/v3/query/personal',
  ]) {
    for (const host of ['api.pinduoduo.com', 'api.yangkeduo.com']) {
      assert.equal(mapLocalMatches(`https://${host}${endpoint}?x=1`).length, 1);
    }
  }

  const mitm = moduleText.split('[MITM]\n', 2)[1];
  assert.match(mitm, /^hostname = %APPEND% api\.pinduoduo\.com, api\.yangkeduo\.com$/m);
  assert.match(mitm, /^tcp-connection = true$/m);
  for (const hostname of ['api.pinduoduo.com', 'api.yangkeduo.com']) {
    assert.ok(moduleText.includes(
      `AND,((DOMAIN,${hostname},extended-matching),(PROTOCOL,QUIC)),REJECT`
    ));
  }
});

test('v16 preserves order counts and logistics detail responses from the 2026-09-08 HAR', {
  skip: !fs.existsSync(latestV16BusinessRegressionHarPath),
}, () => {
  const har = JSON.parse(fs.readFileSync(latestV16BusinessRegressionHarPath, 'utf8'));
  const tabResponses = har.log.entries.filter((entry) =>
    new URL(entry.request.url).pathname === '/api/aristotle/query_order_list_tabs_element'
  );
  assert.ok(tabResponses.length >= 2);
  assert.ok(tabResponses.every((entry) =>
    entry.response?.status === 200 && entry.response.content.text === '{}'
  ), 'the regression HAR must capture the empty order-tab response');
  assert.ok(tabResponses.every((entry) =>
    String(entry.comment).includes('Matched map local rule')
  ));

  const shippingResponses = har.log.entries.filter((entry) =>
    new URL(entry.request.url).pathname.match(/^\/order\/[^/]+\/shipping$/)
  );
  assert.ok(shippingResponses.length >= 2);
  assert.ok(shippingResponses.every((entry) =>
    entry.response?.status === 200 &&
    JSON.parse(entry.response.content.text).shipping?.traces?.length > 0
  ));
  assert.ok(shippingResponses.every((entry) =>
    String(entry.comment).includes('Response body is modified by body rewrite rule')
  ), 'the regression HAR must capture the broad logistics rewrite');

  const bodyRewrite = section('Body Rewrite', 'Map Local');
  assert.equal(bodyRewrite.includes('api\\.pinduoduo\\.com\\/order\\/'), false);
  assert.equal(
    section('Map Local', 'MITM').includes(
      'api\\.pinduoduo\\.com\\/api\\/aristotle\\/query_order_list_tabs_element'
    ),
    false
  );
});

test('v17 preserves personal icon bindings that render existing order badges', {
  skip: !fs.existsSync(latestV17OrderBadgeRegressionHarPath),
}, () => {
  const har = JSON.parse(fs.readFileSync(latestV17OrderBadgeRegressionHarPath, 'utf8'));
  const personalHub = har.log.entries.find((entry) =>
    new URL(entry.request.url).pathname === '/api/philo/personal/hub'
  );
  assert.ok(personalHub);
  const payload = JSON.parse(personalHub.response.content.text);
  assert.equal(payload.red_dot.order_un_receive.text, '待取件1');
  assert.equal(payload.red_dot.order_un_comment.number, 4);
  assert.equal(Object.hasOwn(payload.icon_set, 'icons'), false);
  assert.equal(Object.hasOwn(payload.icon_set, 'top_personal_icons'), false);
  assert.equal(
    String(personalHub.comment).match(/Response body is modified by body rewrite rule/g)?.length,
    4
  );

  const bodyRewrite = section('Body Rewrite', 'Map Local');
  assert.equal(bodyRewrite.includes('[["icon_set","icons"]]'), false);
  assert.equal(bodyRewrite.includes('[["icon_set","top_personal_icons"]]'), false);
});

test('v18 covers the updated chat extension and removes only personal promotional modules', {
  skip: !fs.existsSync(latestV18ChatPersonalRegressionHarPath),
}, () => {
  const har = JSON.parse(fs.readFileSync(latestV18ChatPersonalRegressionHarPath, 'utf8'));
  const paths = har.log.entries.map((entry) => new URL(entry.request.url).pathname);
  assert.ok(paths.includes('/api/zaire_biz/chat/ext_conv/get_conv_list'));
  assert.ok(paths.includes('/api/philo/personal/hub'));

  const mapLocal = section('Map Local', 'MITM');
  assert.ok(mapLocal.includes('api\\/zaire_biz\\/chat\\/ext_conv\\/get_conv_list'));

  const bodyRewrite = section('Body Rewrite', 'Map Local');
  assert.ok(bodyRewrite.includes('[[' + '"personal_banner"' + ']]'));
  assert.ok(bodyRewrite.includes('[[' + '"show_recommend_feed_banner"' + ']]'));
  assert.equal(bodyRewrite.includes('[["icon_set","icons"]]'), false);
  assert.equal(bodyRewrite.includes('[["icon_set","top_personal_icons"]]'), false);
});

test('v19 HAR shows personal marketing icons and order badge bindings share a payload', {
  skip: !fs.existsSync(latestV19ChatPersonalRegressionHarPath),
}, () => {
  const har = JSON.parse(fs.readFileSync(latestV19ChatPersonalRegressionHarPath, 'utf8'));
  const personalHub = har.log.entries.find((entry) =>
    new URL(entry.request.url).pathname === '/api/philo/personal/hub'
  );
  assert.ok(personalHub);
  const payload = JSON.parse(personalHub.response.content.text);
  assert.deepEqual(
    payload.icon_set.icons.map(({ app_name }) => app_name),
    ['five_gifts', 'train', 'first_order_reduce']
  );
  assert.equal(payload.red_dot.order_un_comment.number, 4);
  assert.equal(payload.icon_set.first_personal_icons[0].app_name, 'order_un_pay');

  const bodyRewrite = section('Body Rewrite', 'Map Local');
  assert.equal(bodyRewrite.includes('five_gifts'), false);
  assert.equal(bodyRewrite.includes('first_order_reduce'), false);
  assert.equal(bodyRewrite.includes('[["icon_set","icons"]]'), false);
});

test('v20 blocks the newly observed rotating Pinduoduo launch banner asset family', {
  skip: !fs.existsSync(latestV20SplashRegressionHarPath),
}, () => {
  const har = JSON.parse(fs.readFileSync(latestV20SplashRegressionHarPath, 'utf8'));
  const launchAssets = har.log.entries.filter((entry) => {
    const url = new URL(entry.request.url);
    return url.hostname === 'promotion-2.pddpic.com' &&
      url.pathname.startsWith('/vgt/app_banner/');
  });
  assert.ok(launchAssets.length > 0, 'latest HAR must contain the rotating launch banner family');
  assert.ok(launchAssets.some((entry) => entry.response?.status === 200));
  assert.ok(launchAssets.some((entry) => String(entry.request.headers?.find(({ name }) =>
    name.toLowerCase() === 'user-agent')?.value).includes('BundleID/com.xunmeng.pinduoduo')));

  const rule = section('Rule', 'Body Rewrite');
  assert.ok(
    rule.includes('/vgt/app_banner/'),
    'all rotating app_banner filenames must be blocked without blocking other promotion assets'
  );
});

test('v21 covers app_banner CDN host rotation observed after v20', {
  skip: !fs.existsSync(latestV21HostRotationHarPath),
}, () => {
  const har = JSON.parse(fs.readFileSync(latestV21HostRotationHarPath, 'utf8'));
  const launchAssets = har.log.entries.filter((entry) => {
    const url = new URL(entry.request.url);
    return /^promotion-[0-9]+\.pddpic\.com$/.test(url.hostname) &&
      url.pathname.startsWith('/vgt/app_banner/');
  });
  assert.ok(launchAssets.some((entry) =>
    new URL(entry.request.url).hostname === 'promotion-1.pddpic.com' &&
    entry.response?.status === 200
  ), 'the latest HAR must prove v20 missed the alternate promotion host');
  assert.ok(launchAssets.some((entry) =>
    new URL(entry.request.url).hostname === 'promotion-2.pddpic.com' &&
    /Rejected by rule/.test(entry.comment || '')
  ), 'the latest HAR must prove v20 still blocked its original host');

  const rule = section('Rule', 'Body Rewrite');
  assert.ok(
    rule.includes('^https://promotion-[0-9]+\\.pddpic\\.com/vgt/app_banner/'),
    'the stable app_banner path rule must cover numbered promotion CDN hosts'
  );
});

test('v23 restores the complete homepage feed after the v22 device regression', {
  skip: !fs.existsSync(latestV22ChatPersonalRegressionHarPath),
}, () => {
  const har = JSON.parse(fs.readFileSync(latestV22ChatPersonalRegressionHarPath, 'utf8'));
  const feeds = har.log.entries.filter((entry) =>
    new URL(entry.request.url).pathname === '/api/alexa/cells/hub/v3' &&
    entry.response?.status === 200
  );
  assert.ok(feeds.length > 0, 'latest HAR must include the shared goods feed');

  const initialFeed = feeds.find((entry) => {
    const query = new URL(entry.request.url).searchParams;
    return query.get('page_id') === 'index_list.html' &&
      query.get('page_sn') === '10002' &&
      query.get('scene') === 'homegoods_dy_tpl';
  });
  assert.ok(initialFeed, 'HAR must identify the homepage feed context');
  const payload = JSON.parse(initialFeed.response.content.text);
  const goods = payload.data.goods_list;
  assert.equal(goods.length, 10);
  assert.equal(goods.filter((item) => Object.hasOwn(item?.data || {}, 'ad')).length, 4);

  const rewrite = section('Body Rewrite', 'Map Local');
  assert.equal(rewrite.includes('api\\/alexa\\/cells\\/hub\\/v3'), false);
  assert.equal(rewrite.includes('has("ad")'), false);
});

test('v23 keeps the 11:55 homepage and personal badge payloads intact', {
  skip: !fs.existsSync(latestV23BusinessRegressionHarPath),
}, () => {
  const har = JSON.parse(fs.readFileSync(latestV23BusinessRegressionHarPath, 'utf8'));
  const homeFeeds = har.log.entries.filter((entry) =>
    new URL(entry.request.url).pathname === '/api/alexa/cells/hub/v3'
  );
  assert.equal(homeFeeds.length, 6);
  assert.ok(homeFeeds.every((entry) =>
    entry.response?.status === 200 &&
    JSON.parse(entry.response.content.text).data.goods_list.length > 0 &&
    String(entry.comment).includes('Response body is modified by body rewrite rule')
  ), 'v22 rewrote each successful feed response before the UI failed');

  const personalHub = har.log.entries.find((entry) =>
    new URL(entry.request.url).pathname === '/api/philo/personal/hub'
  );
  assert.ok(personalHub);
  const payload = JSON.parse(personalHub.response.content.text);
  assert.equal(payload.red_dot.order_un_comment.number, 1);
  assert.equal(payload.red_dot.order_un_receive.text, '待取件2');
  assert.deepEqual(payload.icon_set.first_personal_icons.map(({ app_name }) => app_name), [
    'order_un_pay', 'order_groupping', 'order_un_delivery', 'order_un_receive', 'order_un_comment'
  ]);
  assert.deepEqual(payload.icon_set.icons.map(({ app_name }) => app_name), ['train']);
  const rewrite = section('Body Rewrite', 'Map Local');
  assert.equal(rewrite.includes('five_gifts'), false);
  assert.equal(rewrite.includes('first_order_reduce'), false);
});

test('has zero homepage hub rewrites', () => {
  const homepageRules = section('Body Rewrite', 'Map Local')
    .split('\n')
    .filter((line) => line.includes('api\\/alexa\\/homepage\\/hub'));

  assert.deepEqual(homepageRules, []);
});

test('v11 fully passes through homepage hub after v10 still modified complete payloads', {
  skip: !fs.existsSync(latestV10RegressionHarPath),
}, () => {
  const homepageRules = section('Body Rewrite', 'Map Local')
    .split('\n')
    .filter((line) => line.includes('api\\/alexa\\/homepage\\/hub'));
  assert.deepEqual(homepageRules, []);

  const har = JSON.parse(fs.readFileSync(latestV10RegressionHarPath, 'utf8'));
  const homepages = har.log.entries.filter((entry) =>
    entry.response?.status === 200 && entry.request.url.includes('/api/alexa/homepage/hub?')
  );
  assert.equal(homepages.length, 4);

  for (const entry of homepages) {
    const payload = JSON.parse(entry.response.content.text);
    assert.equal(payload.result.icon_set.length, 18);
    assert.ok(payload.result.icon_fold_zone);
    assert.equal(
      payload.result.dy_module.billion_subsidy_entrance_dy.data.data.goods_list.length,
      4
    );
    assert.ok(payload.result.module_order.some(({ module_name }) => module_name === 'icon_set'));
    assert.ok(payload.result.module_order.some(
      ({ module_name }) => module_name === 'billion_subsidy_entrance_dy'
    ));
    assert.equal(
      String(entry.comment).match(/Response body is modified by body rewrite rule/g)?.length,
      4
    );
  }

  const httpDns = har.log.entries.filter((entry) =>
    /^http:\/\/(?:\d{1,3}(?:\.\d{1,3}){3}|\[[0-9a-fA-F:]+\])\/(?:d\d?|v[23]\/d)(?:\?|$)/
      .test(entry.request.url) &&
    entry.request.headers?.some(({ name, value }) =>
      name.toLowerCase() === 'user-agent' && value.includes('com.xunmeng.pinduoduo')
    )
  );
  assert.equal(httpDns.length, 224);
  assert.ok(httpDns.every((entry) => entry.response === undefined));
  assert.ok(httpDns.every((entry) =>
    String(entry.comment).includes('拼多多去广告（QingRex 原生兼容）')
  ));
});

test('passes through shared homepage cells while retaining dedicated chat and personal rules', () => {
  assert.equal(moduleText.includes('api\\/alexa\\/cells\\/hub\\/v3'), false);

  for (const endpoint of [
    '/api/zaire_biz/chat/resource/get_list_data',
    '/api/caterham/v3/query/new_chat_group',
    '/api/alexa/goods/back_up',
    '/api/caterham/v3/query/personal',
  ]) {
    assert.equal(mapLocalMatches(`https://api.pinduoduo.com${endpoint}?x=1`).length, 1);
  }
});

test('v12 passes through search results and homepage product refreshes exposed by v11 HAR', {
  skip: !fs.existsSync(latestV11RegressionHarPath),
}, () => {
  const rewrites = section('Body Rewrite', 'Map Local').split('\n');
  assert.equal(rewrites.some((line) =>
    line.startsWith('http-response-jq ^https:\\/\\/api\\.pinduoduo\\.com\\/search\\?')
  ), false);
  assert.equal(section('Map Local', 'MITM').includes('search_hotquery'), false);

  const har = JSON.parse(fs.readFileSync(latestV11RegressionHarPath, 'utf8'));
  const search = har.log.entries.find((entry) =>
    entry.request.method === 'POST' && new URL(entry.request.url).pathname === '/search'
  );
  assert.equal(search.response.status, 200);
  assert.equal(JSON.parse(search.response.content.text).items.length, 20);
  assert.ok(String(search.comment).includes('Response body is modified by body rewrite rule'));

  const hotQueries = har.log.entries.filter((entry) =>
    new URL(entry.request.url).pathname === '/search_hotquery'
  );
  assert.equal(hotQueries.length, 2);
  assert.ok(hotQueries.every((entry) => entry.response?.status === 200));
  assert.ok(hotQueries.every((entry) => entry.response.content.text === '{}'));
  assert.ok(hotQueries.every((entry) =>
    String(entry.comment).includes('Matched map local rule')
  ));

  const homeFeeds = har.log.entries.filter((entry) =>
    entry.response?.status === 200 && entry.request.url.includes('/api/alexa/cells/hub/v3?')
  );
  const initial = homeFeeds.find((entry) =>
    !new URL(entry.request.url).searchParams.has('refer_page_sn')
  );
  assert.equal(JSON.parse(initial.response.content.text).data.goods_list.length, 10);
  assert.equal(String(initial.comment).includes('modified by body rewrite rule'), false);

  const refreshes = homeFeeds.filter((entry) => {
    const params = new URL(entry.request.url).searchParams;
    return params.get('refer_page_sn') === '10001' &&
      ['10', '109'].includes(params.get('req_action_type'));
  });
  assert.equal(refreshes.length, 2);
  assert.ok(refreshes.every((entry) => JSON.parse(entry.response.content.text).data.goods_list.length === 0));
  assert.ok(refreshes.every((entry) => JSON.parse(entry.response.content.text).has_more === false));
  assert.ok(refreshes.every((entry) =>
    String(entry.comment).includes('Response body is modified by body rewrite rule')
  ));

  const subsidyRefresh = har.log.entries.find((entry) =>
    new URL(entry.request.url).pathname === '/api/alexa/homepage/hub/refresh'
  );
  const subsidyPayload = JSON.parse(subsidyRefresh.response.content.text);
  assert.equal(subsidyRefresh.response.status, 200);
  assert.equal(subsidyPayload.success, true);
  assert.equal(
    subsidyPayload.result.dy_module.billion_subsidy_entrance_dy.data.data.goods_list.length,
    4
  );
  assert.equal(String(subsidyRefresh.comment).includes('[Rewrite]'), false);
});

test('passes through the complete Pinduoduo 8.21 product-detail render exposed by the latest v12 HAR', {
  skip: !fs.existsSync(latestV12DetailRegressionHarPath),
}, () => {
  const har = JSON.parse(fs.readFileSync(latestV12DetailRegressionHarPath, 'utf8'));
  assert.equal(har.log.creator.name, 'Surge iOS');
  assert.equal(har.log.creator.version, '5.102.0');

  const detailRenders = har.log.entries.filter((entry) => {
    if (entry.request.method !== 'POST') return false;
    if (new URL(entry.request.url).pathname !== '/api/oak/integration/render') return false;
    const request = JSON.parse(entry.request.postData.text);
    return request.page_sn === '10014' && Object.hasOwn(request, 'goods_id');
  });
  assert.equal(detailRenders.length, 2);

  for (const entry of detailRenders) {
    const userAgent = entry.request.headers.find(({ name }) => name.toLowerCase() === 'user-agent');
    assert.match(userAgent.value, /BundleID\/com\.xunmeng\.pinduoduo AppVersion\/8\.21\.0/);
    assert.equal(entry.response.status, 200);

    const payload = JSON.parse(entry.response.content.text);
    for (const key of ['goods', 'sku', 'price', 'ui', 'section_list']) {
      assert.ok(Object.hasOwn(payload, key), `detail response must contain ${key}`);
    }
    assert.equal(
      String(entry.comment).match(/Response body is modified by body rewrite rule/g)?.length,
      3
    );
  }

  const detailRewriteRules = section('Body Rewrite', 'Map Local')
    .split('\n')
    .filter((line) => line.includes('api\\/oak\\/integration\\/render'));
  assert.deepEqual(detailRewriteRules, [], 'the complete product-detail response must pass through');
});

test('routes raw Pinduoduo API TLS through the HTTP engine after the latest chat and personal regression', {
  skip: !fs.existsSync(latestChatPersonalRegressionHarPath),
}, () => {
  const har = JSON.parse(fs.readFileSync(latestChatPersonalRegressionHarPath, 'utf8'));
  assert.equal(har.log.creator.name, 'Surge iOS');
  assert.equal(har.log.creator.version, '5.102.0');

  const httpDns = har.log.entries.filter((entry) =>
    /^http:\/\/(?:\d{1,3}(?:\.\d{1,3}){3}|\[[0-9a-fA-F:]+\])\/(?:d\d?|v[23]\/d)(?:\?|$)/
      .test(entry.request.url)
  );
  assert.ok(httpDns.length > 0);
  assert.ok(httpDns.every((entry) => entry.response === undefined));
  assert.ok(httpDns.every((entry) =>
    String(entry.comment).includes('拼多多去广告（QingRex 原生兼容）')
  ));

  const protectedPaths = [
    '/api/zaire_biz/chat/resource/get_list_data',
    '/api/caterham/v3/query/new_chat_group',
    '/api/alexa/goods/back_up',
    '/api/caterham/v3/query/personal',
  ];
  const visibleProtectedRequests = har.log.entries.filter((entry) =>
    protectedPaths.includes(new URL(entry.request.url).pathname)
  );
  assert.deepEqual(visibleProtectedRequests, []);

  const visibleJsonBodies = har.log.entries
    .map((entry) => entry.response?.content?.text)
    .filter((text) => {
      if (typeof text !== 'string') return false;
      try {
        JSON.parse(text);
        return true;
      } catch {
        return false;
      }
    });
  const pageProductImages = har.log.entries.filter((entry) => {
    const url = new URL(entry.request.url);
    return url.hostname.endsWith('.pddpic.com') &&
      /\/(?:mms-(?:goods|material)-image|promo\/goods)\//.test(url.pathname);
  });
  const imagesWithoutVisiblePayload = pageProductImages.filter((entry) => {
    const imageName = new URL(entry.request.url).pathname.split('/').pop();
    return !visibleJsonBodies.some((body) => body.includes(imageName));
  });
  assert.ok(imagesWithoutVisiblePayload.length >= 4);

  const mitm = moduleText.split('[MITM]\n', 2)[1];
  assert.match(mitm, /^hostname = %APPEND% api\.pinduoduo\.com$/m);
  assert.match(mitm, /^tcp-connection = true$/m);
});

test('HAR proves refer_page_sn alone cannot distinguish the shared homepage product feed', {
  skip: !fs.existsSync(latestV9RegressionHarPath),
}, () => {
  const har = JSON.parse(fs.readFileSync(latestV9RegressionHarPath, 'utf8'));
  const feeds = har.log.entries.filter((entry) =>
    entry.request.url.includes('/api/alexa/cells/hub/v3?')
  );
  assert.ok(feeds.length > 0);
  for (const entry of feeds) {
    const params = new URL(entry.request.url).searchParams;
    assert.equal(params.get('page_sn'), '10002');
    assert.equal(params.get('page_id'), 'index_list.html');
    assert.equal(params.get('scene'), 'homegoods_dy_tpl');
  }
  assert.ok(feeds.some((entry) =>
    new URL(entry.request.url).searchParams.get('refer_page_sn') === '10001'
  ));
});

test('keeps QingRex ad blocks but leaves meta fully reachable like the July 2025 history', () => {
  for (const host of [
    'titan.pinduoduo.com',
    'xg.pinduoduo.com',
    'cdl-1.pddpic.com',
    'cdl-p2.pddpic.com',
    'cd-1.pddpic.com',
    'apm.pinduoduo.com',
    'th-b.pinduoduo.com',
    'ta.pinduoduo.com',
    'th.pinduoduo.com',
    'th-a.pinduoduo.com',
    'ta-a.pinduoduo.com',
    'apm-a.pinduoduo.com',
  ]) {
    assert.ok(moduleText.includes(`DOMAIN,${host},REJECT`), `${host} must stay blocked`);
  }
  assert.equal(moduleText.includes('DOMAIN,meta.pinduoduo.com,REJECT'), false);
  assert.equal(moduleText.includes('[URL Rewrite]'), false);
  assert.match(
    moduleText,
    /^hostname = %APPEND% api\.pinduoduo\.com, api\.yangkeduo\.com$/m
  );
});

test('removes the custom meta filter and homepage ordering script', () => {
  assert.equal(moduleText.includes('[Script]'), false);
  assert.equal(moduleText.includes('type=http-response'), false);
  assert.equal(fs.existsSync(subsidyScriptPath), false);
  assert.equal(fs.existsSync(obsoleteScriptPath), false);
});

test('latest v6 HAR proves the filtered meta response still failed on device', {
  skip: !fs.existsSync(latestV6HarPath),
}, () => {
  const har = JSON.parse(fs.readFileSync(latestV6HarPath, 'utf8'));
  const abtests = har.log.entries.filter((entry) =>
    entry.request.url.includes('/api/app/v2/abtest')
  );
  assert.ok(abtests.length > 0);
  assert.ok(abtests.every((entry) =>
    !entry.response && String(entry.comment).includes('Matched URL rewrite rule')
  ));

  const experiments = har.log.entries.filter((entry) =>
    entry.response && entry.request.url.includes('/api/app/v2/experiment')
  );
  assert.ok(experiments.length > 0);
  assert.ok(experiments.every((entry) =>
    Object.keys(JSON.parse(entry.response.content.text).ks).length === 2 &&
    String(entry.comment).includes('Response is modified by script')
  ));
});

test('keeps current Pinduoduo HTTPDNS endpoints from bypassing named-host rewrites', () => {
  assert.match(moduleText, /\\\/\(\?:d\\d\?\|v\[23\]\\\/d\)/);
  assert.match(moduleText, /PROTOCOL,QUIC/);

  const ipv4Rule = moduleText.split('\n').find((line) =>
    line.includes('URL-REGEX') && line.includes('25[0-5]')
  );
  assert.ok(ipv4Rule);
  const patternText = ipv4Rule.match(/URL-REGEX,"([^"]+)"/)[1].replaceAll('\\/', '/');
  const pattern = new RegExp(patternText);
  assert.equal(pattern.test('http://114.110.96.26/v2/d?id=45237&type=addrs'), true);
  assert.equal(pattern.test('http://101.35.212.35/v3/d?type=addrs&id=1'), true);
  assert.equal(pattern.test('http://81.69.130.131/d4?type=ADDRS'), true);
  assert.equal(pattern.test('http://114.110.96.26/v4/d?id=45237&type=addrs'), false);
});

test('latest HAR proves v8 leaked the Pinduoduo v2 HTTPDNS endpoint', {
  skip: !fs.existsSync(latestChatHarPath) || !fs.existsSync(latestPersonalHarPath),
}, () => {
  const expectedV2DnsCounts = new Map([
    ['2026-08-13-122121.har', 12],
    ['2026-08-13-140744.har', 8],
  ]);
  for (const harPath of [latestChatHarPath, latestPersonalHarPath]) {
    const har = JSON.parse(fs.readFileSync(harPath, 'utf8'));
    const entries = har.log.entries;
    const v2Dns = entries.filter((entry) =>
      /^http:\/\/\d{1,3}(?:\.\d{1,3}){3}\/v2\/d\?/.test(entry.request.url) &&
      entry.request.headers?.some(({ name, value }) =>
        name.toLowerCase() === 'user-agent' && value.includes('com.xunmeng.pinduoduo')
      )
    );
    assert.equal(v2Dns.length, expectedV2DnsCounts.get(path.basename(harPath)));
    assert.ok(v2Dns.every((entry) => entry.response?.status === 200));
    assert.ok(v2Dns.every((entry) =>
      !String(entry.comment).includes('拼多多去广告（QingRex 原生兼容）')
    ));

    const scopedPageFeeds = entries.filter((entry) => {
      if (!entry.request.url.includes('/api/alexa/cells/hub/v3?')) return false;
      const source = new URL(entry.request.url).searchParams.get('refer_page_sn');
      return source === '10001' || source === '10031';
    });
    assert.equal(scopedPageFeeds.length, 0,
      `${path.basename(harPath)} cannot prove the scoped feed rewrite ran`);
  }
});

test('latest v9 HAR proves the homepage regression and retained HTTPDNS protection', {
  skip: !fs.existsSync(latestV9RegressionHarPath),
}, () => {
  const har = JSON.parse(fs.readFileSync(latestV9RegressionHarPath, 'utf8'));
  const homepages = har.log.entries.filter((entry) =>
    entry.response?.status === 200 && entry.request.url.includes('/api/alexa/homepage/hub?')
  );
  assert.ok(homepages.length > 0);

  for (const entry of homepages) {
    const payload = JSON.parse(entry.response.content.text);
    assert.equal(Object.hasOwn(payload.result, 'icon_set'), false);
    assert.equal(Object.hasOwn(payload.result, 'icon_fold_zone'), true);
    assert.equal(
      payload.result.dy_module.billion_subsidy_entrance_dy.data.data.title,
      '官方补贴'
    );
    assert.ok(
      payload.result.dy_module.billion_subsidy_entrance_dy.data.data.goods_list.length > 0
    );
  }

  const httpDns = har.log.entries.filter((entry) =>
    /^http:\/\/(?:\d{1,3}(?:\.\d{1,3}){3}|\[[0-9a-fA-F:]+\])\/(?:d\d?|v[23]\/d)(?:\?|$)/
      .test(entry.request.url) &&
    entry.request.headers?.some(({ name, value }) =>
      name.toLowerCase() === 'user-agent' && value.includes('com.xunmeng.pinduoduo')
    )
  );
  assert.equal(httpDns.length, 424);
  assert.deepEqual(
    Object.fromEntries(Object.entries(httpDns.reduce((counts, entry) => {
      const requestPath = new URL(entry.request.url).pathname;
      counts[requestPath] = (counts[requestPath] || 0) + 1;
      return counts;
    }, {})).sort()),
    { '/d4': 31, '/v2/d': 83, '/v3/d': 310 }
  );
  assert.ok(httpDns.every((entry) => entry.response === undefined));
  assert.ok(httpDns.every((entry) =>
    String(entry.comment).includes('拼多多去广告（QingRex 原生兼容）')
  ));

  const misclassifiedHomepageFeeds = har.log.entries.filter((entry) =>
    entry.response?.status === 200 &&
    entry.request.url.includes('/api/alexa/cells/hub/v3?') &&
    new URL(entry.request.url).searchParams.get('refer_page_sn') === '10001'
  );
  assert.equal(misclassifiedHomepageFeeds.length, 2);
  for (const entry of misclassifiedHomepageFeeds) {
    const payload = JSON.parse(entry.response.content.text);
    const params = new URL(entry.request.url).searchParams;
    assert.equal(params.get('page_sn'), '10002');
    assert.equal(params.get('page_id'), 'index_list.html');
    assert.equal(params.get('scene'), 'homegoods_dy_tpl');
    assert.equal(payload.has_more, false);
    assert.deepEqual(payload.data.goods_list, []);
    assert.ok(String(entry.comment).includes('Response body is modified by body rewrite rule'));
  }
});

test('full-meta HAR proves both config families and the subsidy card were delivered together', {
  skip: !fs.existsSync(fullMetaHarPath),
}, () => {
  const har = JSON.parse(fs.readFileSync(fullMetaHarPath, 'utf8'));
  const entries = har.log.entries;
  const experiments = entries.filter((entry) =>
    /^https:\/\/meta\.pinduoduo\.com\/api\/app\/v2\/(?:abtest|experiment)/.test(entry.request.url)
  );
  assert.equal(experiments.length, 2);
  assert.ok(experiments.every((entry) => entry.response.status === 200));
  assert.ok(experiments.reduce((sum, entry) => sum + entry.response.content.text.length, 0) > 700000);

  const homepage = entries.find((entry) => entry.request.url.includes('/api/alexa/homepage/hub?'));
  assert.ok(homepage);
  const payload = JSON.parse(homepage.response.content.text);
  assert.equal(
    payload.result.dy_module.billion_subsidy_entrance_dy.data.data.title,
    '官方补贴'
  );
  assert.ok(payload.result.dy_module.billion_subsidy_entrance_dy.data.data.goods_list.length > 0);
});

test('documents only the current Pinduoduo module', () => {
  assert.match(readmeText, /`Module\/PinduoduoNative\.sgmodule` \| 拼多多去广告（QingRex 原生兼容） \| AdBlock \|/);
  assert.equal(readmeText.includes('Module/PinduoduoAds.sgmodule'), false);
});
