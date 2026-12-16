const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 15 Pro Max'], userAgent: devices['iPhone 15 Pro Max'].userAgent + ' EzyourlifeApp/1 (iOS)' });
  await ctx.addInitScript(() => {
    const prices = { p100: '₹99.00', p250: '₹249.00', p500: '₹499.00', p1000: '₹999.00' };
    window.Capacitor = {
      platform: 'ios', isNative: true,
      getPlatform: () => 'ios', isNativePlatform: () => true,
      isPluginAvailable: () => true,
      PluginHeaders: [{ name: 'NativePurchases', methods: [{ name: 'getProducts', rtype: 'promise' }, { name: 'purchaseProduct', rtype: 'promise' }, { name: 'addListener', rtype: 'callback' }] }],
      nativePromise: async (plugin, method, opts) => {
        if (plugin === 'NativePurchases' && method === 'getProducts') {
          return { products: (opts.productIdentifiers || []).map((id) => ({ identifier: id, priceString: prices[id.split('.').pop()] })) };
        }
        return {};
      },
      nativeCallback: () => 'cb', triggerEvent: () => true, DEBUG: false, Exception: Error,
    };
    window.webkit = { messageHandlers: { bridge: { postMessage: () => {} } } };
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  await p.goto('https://ezyourlife.com/credits', { waitUntil: 'networkidle' });
  await p.waitForTimeout(3000);
  const h = await p.evaluate(() => { const el=[...document.querySelectorAll('button')].find(x=>/Buy .* credits for/.test(x.textContent)); if(!el) return null; el.scrollIntoView({block:'center'}); return el.textContent; });
  console.log('buy button:', h);
  await p.waitForTimeout(800);
  await p.screenshot({ path: 'packs.png' });
  await b.close();
})();
