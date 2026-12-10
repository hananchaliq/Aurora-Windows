import fs from 'fs';
import path from 'path';
import { BrowserWindow, safeStorage, session } from 'electron';
import { ALLOWED_YTMUSIC_COOKIES, YTMusicCookieSession } from './ytmusic';

const LOGIN_PARTITION = 'persist:aurora-ytmusic';
const ALLOWED_LOGIN_HOSTS = [
  'music.youtube.com',
  'youtube.com',
  'www.youtube.com',
  'accounts.google.com',
  'accounts.youtube.com',
  'consent.google.com',
  'consent.youtube.com',
  'myaccount.google.com',
  'google.com',
  'www.google.com',
];

function isAllowedHost(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:') return false;
    const h = parsed.hostname.toLowerCase();
    return ALLOWED_LOGIN_HOSTS.some((allowed) => h === allowed || h.endsWith(`.${allowed}`));
  } catch {
    return false;
  }
}

function isTrustedCookieDomain(domain?: string): boolean {
  if (!domain) return false;
  const d = domain.replace(/^\./, '').toLowerCase();
  return (
    d === 'youtube.com' ||
    d.endsWith('.youtube.com') ||
    d === 'google.com' ||
    d.endsWith('.google.com')
  );
}

export class YTMusicAuthService {
  private sessionFile: string;
  private current: YTMusicCookieSession | null = null;

  constructor(userDataDir: string) {
    this.sessionFile = path.join(userDataDir, 'ytmusic-session.dat');
    this.load();
  }

  private load() {
    try {
      if (!fs.existsSync(this.sessionFile)) return;
      if (!safeStorage.isEncryptionAvailable()) {
        // Fail closed: never read or trust unencrypted auth cookies from disk
        this.current = null;
        return;
      }
      const raw = fs.readFileSync(this.sessionFile);
      const jsonStr = safeStorage.decryptString(raw);
      const parsed = JSON.parse(jsonStr) as YTMusicCookieSession;
      if (parsed?.cookies && (parsed.cookies.SAPISID || parsed.cookies['__Secure-3PAPISID'])) {
        this.current = parsed;
      }
    } catch {
      this.current = null;
    }
  }

  private save() {
    if (!this.current) {
      if (fs.existsSync(this.sessionFile)) fs.unlinkSync(this.sessionFile);
      return;
    }
    if (!safeStorage.isEncryptionAvailable()) {
      // Fail closed: keep session in memory only if OS encryption is unavailable
      return;
    }
    const str = JSON.stringify(this.current);
    const data = safeStorage.encryptString(str);
    fs.writeFileSync(this.sessionFile, data);
  }

  getSession(): YTMusicCookieSession | null {
    return this.current;
  }

  getSummary() {
    return {
      isSignedIn: Boolean(this.current),
      profile: this.current?.profile,
      updatedAt: this.current?.updatedAt,
    };
  }

  async signOut() {
    this.current = null;
    this.save();
    try {
      await session.fromPartition(LOGIN_PARTITION).clearStorageData({
        storages: ['cookies', 'localstorage', 'shadercache'],
      });
    } catch {
      // ignore partition cleanup errors
    }
    return this.getSummary();
  }

  async openLoginWindow(parent: BrowserWindow | null): Promise<ReturnType<YTMusicAuthService['getSummary']>> {
    return new Promise((resolve) => {
      const loginWin = new BrowserWindow({
        width: 520,
        height: 700,
        parent: parent ?? undefined,
        modal: false,
        title: 'Masuk YouTube Music — Aurora',
        backgroundColor: '#0b0c10',
        autoHideMenuBar: true,
        webPreferences: {
          partition: LOGIN_PARTITION,
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
        },
      });

      loginWin.webContents.setWindowOpenHandler(({ url }) => {
        if (isAllowedHost(url)) {
          void loginWin.loadURL(url);
        }
        return { action: 'deny' };
      });

      loginWin.webContents.on('will-navigate', (event, targetUrl) => {
        if (!isAllowedHost(targetUrl)) {
          event.preventDefault();
        }
      });

      let finished = false;
      const tryCaptureCookies = async () => {
        if (finished || loginWin.isDestroyed()) return;
        try {
          const allCookies = await loginWin.webContents.session.cookies.get({});
          const ytCookies: Record<string, string> = {};
          for (const c of allCookies) {
            if (isTrustedCookieDomain(c.domain) && ALLOWED_YTMUSIC_COOKIES.has(c.name)) {
              ytCookies[c.name] = c.value;
            }
          }
          if (ytCookies.SAPISID || ytCookies['__Secure-3PAPISID']) {
            finished = true;
            let displayName = 'Akun YouTube Music';
            let avatarURL: string | undefined;
            try {
              const info = await loginWin.webContents.executeJavaScript(`
                (function() {
                  const img = document.querySelector('img#img.yt-img-shadow, ytmusic-settings-button img');
                  const alt = img?.getAttribute('alt') || '';
                  return { name: alt, avatar: img?.src || '' };
                })()
              `);
              if (info?.name) displayName = String(info.name);
              if (info?.avatar && String(info.avatar).startsWith('https://')) {
                avatarURL = String(info.avatar);
              }
            } catch {
              // ignore DOM read error
            }

            this.current = {
              cookies: ytCookies,
              updatedAt: Date.now(),
              profile: { displayName, avatarURL },
            };
            this.save();
            loginWin.close();
            resolve(this.getSummary());
          }
        } catch {
          // wait for login completion
        }
      };

      loginWin.webContents.on('did-navigate', () => {
        void tryCaptureCookies();
      });
      loginWin.webContents.on('did-finish-load', () => {
        void tryCaptureCookies();
      });
      loginWin.on('closed', () => {
        if (!finished) {
          finished = true;
          resolve(this.getSummary());
        }
      });

      void loginWin.loadURL('https://music.youtube.com');
    });
  }
}
