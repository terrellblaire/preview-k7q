// Which currency to show prices in: the visitor's choice (remembered on this device), or else the currency of
// the country in their browser's language settings (e.g. en-GB → GBP, ur-PK → PKR), or else US dollars.
window.AZCurrency = (() => {
  // ISO 3166 country → ISO 4217 currency.
  const BY_COUNTRY = {
    AD: 'EUR', AE: 'AED', AF: 'AFN', AG: 'XCD', AL: 'ALL', AM: 'AMD', AO: 'AOA', AR: 'ARS', AT: 'EUR', AU: 'AUD', AZ: 'AZN',
    BA: 'BAM', BB: 'BBD', BD: 'BDT', BE: 'EUR', BF: 'XOF', BG: 'BGN', BH: 'BHD', BI: 'BIF', BJ: 'XOF', BN: 'BND', BO: 'BOB',
    BR: 'BRL', BS: 'BSD', BT: 'BTN', BW: 'BWP', BY: 'BYN', BZ: 'BZD', CA: 'CAD', CD: 'CDF', CF: 'XAF', CG: 'XAF', CH: 'CHF',
    CI: 'XOF', CL: 'CLP', CM: 'XAF', CN: 'CNY', CO: 'COP', CR: 'CRC', CU: 'CUP', CV: 'CVE', CY: 'EUR', CZ: 'CZK', DE: 'EUR',
    DJ: 'DJF', DK: 'DKK', DM: 'XCD', DO: 'DOP', DZ: 'DZD', EC: 'USD', EE: 'EUR', EG: 'EGP', ER: 'ERN', ES: 'EUR', ET: 'ETB',
    FI: 'EUR', FJ: 'FJD', FR: 'EUR', GA: 'XAF', GB: 'GBP', GD: 'XCD', GE: 'GEL', GH: 'GHS', GM: 'GMD', GN: 'GNF', GQ: 'XAF',
    GR: 'EUR', GT: 'GTQ', GW: 'XOF', GY: 'GYD', HK: 'HKD', HN: 'HNL', HR: 'EUR', HT: 'HTG', HU: 'HUF', ID: 'IDR', IE: 'EUR',
    IL: 'ILS', IN: 'INR', IQ: 'IQD', IR: 'IRR', IS: 'ISK', IT: 'EUR', JM: 'JMD', JO: 'JOD', JP: 'JPY', KE: 'KES', KG: 'KGS',
    KH: 'KHR', KM: 'KMF', KN: 'XCD', KR: 'KRW', KW: 'KWD', KZ: 'KZT', LA: 'LAK', LB: 'LBP', LC: 'XCD', LI: 'CHF', LK: 'LKR',
    LR: 'LRD', LS: 'LSL', LT: 'EUR', LU: 'EUR', LV: 'EUR', LY: 'LYD', MA: 'MAD', MC: 'EUR', MD: 'MDL', ME: 'EUR', MG: 'MGA',
    MK: 'MKD', ML: 'XOF', MM: 'MMK', MN: 'MNT', MO: 'MOP', MR: 'MRU', MT: 'EUR', MU: 'MUR', MV: 'MVR', MW: 'MWK', MX: 'MXN',
    MY: 'MYR', MZ: 'MZN', NA: 'NAD', NE: 'XOF', NG: 'NGN', NI: 'NIO', NL: 'EUR', NO: 'NOK', NP: 'NPR', NZ: 'NZD', OM: 'OMR',
    PA: 'PAB', PE: 'PEN', PG: 'PGK', PH: 'PHP', PK: 'PKR', PL: 'PLN', PS: 'ILS', PT: 'EUR', PY: 'PYG', QA: 'QAR', RO: 'RON',
    RS: 'RSD', RU: 'RUB', RW: 'RWF', SA: 'SAR', SB: 'SBD', SC: 'SCR', SD: 'SDG', SE: 'SEK', SG: 'SGD', SI: 'EUR', SK: 'EUR',
    SL: 'SLE', SM: 'EUR', SN: 'XOF', SO: 'SOS', SR: 'SRD', SS: 'SSP', ST: 'STN', SV: 'USD', SY: 'SYP', SZ: 'SZL', TD: 'XAF',
    TG: 'XOF', TH: 'THB', TJ: 'TJS', TL: 'USD', TM: 'TMT', TN: 'TND', TO: 'TOP', TR: 'TRY', TT: 'TTD', TW: 'TWD', TZ: 'TZS',
    UA: 'UAH', UG: 'UGX', US: 'USD', UY: 'UYU', UZ: 'UZS', VA: 'EUR', VC: 'XCD', VE: 'VES', VN: 'VND', VU: 'VUV', WS: 'WST',
    XK: 'EUR', YE: 'YER', ZA: 'ZAR', ZM: 'ZMW', ZW: 'ZWL',
  };
  // Listed first in the menu: currencies of countries with many clients expected.
  const COMMON = ['USD', 'EUR', 'GBP', 'SAR', 'AED', 'PKR', 'INR', 'BDT', 'IDR', 'MYR', 'TRY', 'EGP', 'NGN', 'CAD', 'AUD'];
  const KEY = 'az_currency';

  function guess() {
    for (const tag of navigator.languages || [navigator.language || 'en-US']) {
      try {
        const region = new Intl.Locale(tag).maximize().region;
        if (region && BY_COUNTRY[region]) return BY_COUNTRY[region];
      } catch { /* not a valid tag */ }
    }
    return 'USD';
  }
  function get(rates) {
    let c = null;
    try { c = localStorage.getItem(KEY); } catch { /* storage blocked */ }
    c = c || guess();
    return rates && rates[c] ? c : 'USD';
  }
  function set(c) { try { localStorage.setItem(KEY, c); } catch { /* storage blocked */ } }
  function name(c) {
    try { return new Intl.DisplayNames([window.AZI18N?.locale || 'en'], { type: 'currency' }).of(c); } catch { return c; }
  }
  // Menu options: common currencies first, then all others with a rate, by name.
  function options(rates) {
    const all = Object.keys(rates || { USD: 1 }).filter((c) => /^[A-Z]{3}$/.test(c));
    const first = COMMON.filter((c) => all.includes(c));
    const rest = all.filter((c) => !first.includes(c)).sort((a, b) => name(a).localeCompare(name(b)));
    return [...first, ...rest];
  }
  return { BY_COUNTRY, guess, get, set, name, options };
})();
