export type DeviceType = 'mobile' | 'tablet' | 'desktop';

export interface DeviceInfo {
  deviceType: DeviceType;
  deviceModel: string;
  os: string;
  browser: string;
  screenRes: string;
  language: string;
  timezone: string;
  referrer: string;
}

function clamp(value: string, max: number, fallback = 'Unknown'): string {
  const clean = value.trim();
  if (!clean) return fallback;
  return clean.slice(0, max);
}

export function detectDeviceInfo(): DeviceInfo {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const platform = typeof navigator !== 'undefined' ? navigator.platform || '' : '';
  const maxTouchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0;
  const screenWidth = typeof window !== 'undefined' ? window.screen?.width || window.innerWidth || 0 : 0;
  const screenHeight = typeof window !== 'undefined' ? window.screen?.height || window.innerHeight || 0 : 0;

  // 1. OS Detection
  let os = 'Unknown OS';
  if (/Android/i.test(ua)) {
    const match = ua.match(/Android\s([\d.]+)/i);
    os = match ? `Android ${match[1].split('.').slice(0, 2).join('.')}` : 'Android';
  } else if (/iPhone|iPad|iPod/i.test(ua) || (platform === 'MacIntel' && maxTouchPoints > 1)) {
    const match = ua.match(/OS\s([\d_]+)/i);
    os = match ? `iOS ${match[1].replace(/_/g, '.').split('.').slice(0, 2).join('.')}` : 'iOS';
  } else if (/Windows NT 10\.0/i.test(ua)) {
    os = 'Windows 10/11';
  } else if (/Windows/i.test(ua)) {
    os = 'Windows';
  } else if (/CrOS/i.test(ua)) {
    os = 'ChromeOS';
  } else if (/Mac OS X/i.test(ua)) {
    os = 'macOS';
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
  }

  // 2. Device Type Detection
  const isIpad = /iPad/i.test(ua) || (platform === 'MacIntel' && maxTouchPoints > 1);
  const isTablet = isIpad || (/Tablet|PlayBook|Silk/i.test(ua) && !/Mobile/i.test(ua)) || (/Android/i.test(ua) && !/Mobile/i.test(ua));
  const isMobile = !isTablet && /Mobi|iPhone|iPod|Android|webOS|BlackBerry|Opera Mini|IEMobile/i.test(ua);

  let deviceType: DeviceType = 'desktop';
  if (isTablet) deviceType = 'tablet';
  else if (isMobile) deviceType = 'mobile';
  else if (screenWidth > 0 && screenWidth <= 767 && maxTouchPoints > 0) deviceType = 'mobile';

  // 3. Friendly Device Model Detection
  let deviceModel = 'Desktop PC';
  if (/iPhone/i.test(ua)) {
    deviceModel = 'Apple iPhone';
  } else if (isIpad) {
    deviceModel = 'Apple iPad';
  } else if (/Android/i.test(ua)) {
    if (/Samsung|SM-[A-Z0-9]+/i.test(ua)) {
      const sm = ua.match(/SM-[A-Z0-9]+/i);
      deviceModel = sm ? `Samsung (${sm[0]})` : 'Samsung Galaxy';
    } else if (/TECNO/i.test(ua)) {
      deviceModel = 'TECNO Mobile';
    } else if (/Infinix/i.test(ua)) {
      deviceModel = 'Infinix Mobile';
    } else if (/itel/i.test(ua)) {
      deviceModel = 'itel Mobile';
    } else if (/Redmi|Xiaomi|POCO|M20|M21|22\d{2}/i.test(ua)) {
      deviceModel = 'Xiaomi / Redmi';
    } else if (/Pixel/i.test(ua)) {
      const px = ua.match(/Pixel\s?[A-Za-z0-9]+/i);
      deviceModel = px ? `Google ${px[0]}` : 'Google Pixel';
    } else if (/HUAWEI|ELE-|VOG-|MAR-|ANE-/i.test(ua)) {
      deviceModel = 'Huawei Mobile';
    } else if (/OPPO|CPH\d+/i.test(ua)) {
      deviceModel = 'OPPO Mobile';
    } else if (/vivo/i.test(ua)) {
      deviceModel = 'vivo Mobile';
    } else {
      deviceModel = deviceType === 'tablet' ? 'Android Tablet' : 'Android Phone';
    }
  } else if (/Macintosh|Mac OS X/i.test(ua)) {
    deviceModel = 'Apple Mac';
  } else if (/CrOS/i.test(ua)) {
    deviceModel = 'Chromebook';
  } else if (/Windows/i.test(ua)) {
    deviceModel = 'Windows PC';
  } else if (/Linux/i.test(ua)) {
    deviceModel = 'Linux Computer';
  }

  // 4. Browser Detection
  let browser = 'Other Browser';
  if (/SamsungBrowser/i.test(ua)) browser = 'Samsung Internet';
  else if (/EdgA|EdgiOS|Edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/FxiOS|Firefox/i.test(ua)) browser = 'Firefox';
  else if (/CriOS|Chrome/i.test(ua) && !/Edg/i.test(ua)) browser = 'Chrome';
  else if (/Safari/i.test(ua) && !/Chrome|CriOS|Android/i.test(ua)) browser = 'Safari';

  // 5. Screen Resolution
  const screenRes = screenWidth && screenHeight ? `${screenWidth}x${screenHeight}` : 'Unknown';

  // 6. Browser Language
  const language = typeof navigator !== 'undefined' ? navigator.language || 'so' : 'so';

  // 7. Timezone (Privacy-safe region indicator)
  let timezone = 'UTC';
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    timezone = 'UTC';
  }

  // 8. Referrer
  let referrer = 'Direct';
  try {
    if (typeof document !== 'undefined' && document.referrer) {
      const url = new URL(document.referrer);
      if (url.hostname && url.hostname !== window.location.hostname) {
        referrer = url.hostname.replace(/^www\./, '');
      }
    }
  } catch {
    referrer = 'Direct';
  }

  return {
    deviceType,
    deviceModel: clamp(deviceModel, 80, 'Device'),
    os: clamp(os, 40, 'Unknown OS'),
    browser: clamp(browser, 40, 'Browser'),
    screenRes: clamp(screenRes, 24, 'Unknown'),
    language: clamp(language, 16, 'so'),
    timezone: clamp(timezone, 64, 'UTC'),
    referrer: clamp(referrer, 120, 'Direct'),
  };
}
