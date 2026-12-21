import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAccount, useBalance, useChainId } from "wagmi";
import { evmEnabledChains } from "@ysk-mint/config";
import { ConnectBar } from "../features/wallet/ConnectBar.tsx";
import { CommandPalette } from "../shared/ui/CommandPalette.tsx";
import { LiveDock } from "../shared/ui/LiveDock.tsx";
import { useNativeWallets } from "../lib/nativeWallets.ts";
import { canonicalLocale, localeFromPathname, stripLocalePrefix, type LocaleId } from "../lib/locale.ts";
import { useResolvedTheme, useUserSettings } from "../lib/userSettings.ts";
import { DocumentHead } from "./DocumentHead.tsx";
import { LocaleLink, useSwitchLocale } from "./LocaleLink.tsx";
import i18n, { LOCALES } from "../lib/i18n.ts";

const EXPLORE_NAV = [
  ["/", "nav.lp"],
  ["/stocks", "nav.stocks"],
  ["/lend", "nav.lend"],
  ["/scale", "nav.scale"],
] as const;

const LAUNCH_URL = "https://starboard.ysk.cc/launch";

function meshUrlForLocale(locale: LocaleId): string {
  if (locale === "zh-HK") return "https://mesh.ysk.hk/zh-hk/";
  if (locale === "zh-CN") return "https://mesh.ysk.hk/zh-cn/";
  return "https://mesh.ysk.hk/";
}

const LEGAL = [
  ["/about", "nav.about"],
  ["/donate", "nav.donate"],
  ["/terms", "nav.terms"],
  ["/disclaimer", "nav.disclaimer"],
] as const;

const ECOSYSTEM_LINKS = [
  ["https://ysk.hk/", "YSK Limited ↗"],
  ["https://ysk.hk/products/ysk-kit", "YSK Kit ↗"],
  ["https://ysk.hk/products/ysk-server", "YSK Server ↗"],
  ["https://ysk.hk/products/ysk-omni", "YSK Omni ↗"],
  ["https://github.com/yanshekki/ysk-mint", "GitHub ↗"],
] as const;

const GITHUB = "https://github.com/yanshekki/ysk-mint";

function navOn(path: string, href: string) {
  const rest = stripLocalePrefix(path);
  if (href === "/") return rest === "/" || rest.startsWith("/pair/");
  return rest === href || rest.startsWith(href);
}

const APP_VERSION = import.meta.env.VITE_APP_VERSION || "";
const APP_BUILD = import.meta.env.VITE_APP_BUILD || "";

function FooterVersion() {
  const { t } = useTranslation();
  const [stale, setStale] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void fetch("/version.json", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { build?: string } | null) => {
        if (cancelled || !json?.build || !APP_BUILD) return;
        if (json.build !== APP_BUILD) setStale(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  if (!APP_VERSION) return null;
  return (
    <span className="bot-ver" title={APP_BUILD}>
      {t("app.version", { v: APP_VERSION })}
      {stale ? (
        <button type="button" className="bot-reload" onClick={() => globalThis.location.reload()}>
          {t("app.reload")}
        </button>
      ) : null}
    </span>
  );
}

function gasLabel(formatted?: string) {
  if (!formatted) return "";
  const n = Number(formatted);
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n < 0.001) return " <0.001";
  return ` ${n.toLocaleString(undefined, { maximumFractionDigits: 3 })}`;
}

export function Shell() {
  const { t } = useTranslation();
  const loc = useLocation();
  const switchLocale = useSwitchLocale();
  const resolvedTheme = useResolvedTheme();
  const patchSettings = useUserSettings((s) => s.patch);
  const chainId = useChainId();
  const { address, isConnected } = useAccount();
  const bal = useBalance({ address });
  const native = useNativeWallets();
  const chain = evmEnabledChains().find((c) => c.chainId === chainId);
  const [menuOpen, setMenuOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);

  useEffect(() => {
    const urlLng = localeFromPathname(loc.pathname);
    if (canonicalLocale(i18n.language) !== urlLng) void i18n.changeLanguage(urlLng);
  }, [loc.pathname]);

  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo(0, 0);
  }, [loc.pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [menuOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
        return;
      }
      if (e.key === "/" && !cmdOpen) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target as HTMLElement | null)?.isContentEditable) return;
        e.preventDefault();
        setCmdOpen(true);
      }
      if (e.key === "Escape" && menuOpen) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [cmdOpen, menuOpen]);

  const sessionChips: string[] = [];
  if (isConnected) sessionChips.push(`${chain?.short ?? "EVM"}${gasLabel(bal.data?.formatted)}`);
  if (native.nearAccount) sessionChips.push("NEAR");
  if (native.cardanoAddress) sessionChips.push("ADA");
  if (native.solanaAddress) sessionChips.push("SOL");
  if (native.suiAddress) sessionChips.push("SUI");
  if (native.aptosAddress) sessionChips.push("APT");
  if (native.tonAddress) sessionChips.push("TON");

  const urlLocale = localeFromPathname(loc.pathname);
  const meshUrl = meshUrlForLocale(urlLocale);
  const toolNav = [
    { href: LAUNCH_URL, key: "nav.create", external: true, accent: true },
    { href: meshUrl, key: "nav.mesh", external: true, accent: false },
    { href: "/me", key: "nav.me", external: false, accent: false },
    { href: "/settings", key: "nav.settings", external: false, accent: false },
  ] as const;

  const activeLang = LOCALES.some((l) => l.id === canonicalLocale(i18n.language))
    ? canonicalLocale(i18n.language)
    : "zh-HK";

  return (
    <div className="app">
      <DocumentHead />

      {/* Fixed 5-column architectural grid guides (matching ysk.hk) */}
      <div className="arch-grid-guides" aria-hidden="true">
        <div className="arch-grid-guides__inner">
          <div className="arch-grid-guides__col" />
          <div className="arch-grid-guides__col" />
          <div className="arch-grid-guides__col" />
          <div className="arch-grid-guides__col" />
          <div className="arch-grid-guides__col" />
        </div>
      </div>

      {/* Fixed 66px 5-column Architectural Navbar */}
      <header className="topbar ysk-navbar">
        <div className="arch-shell">
          <div className="ysk-nav-grid">
            <div className="ysk-nav-brand">
              <LocaleLink to="/" className="ysk-logo-link">
                <img src="/logo.svg" width={32} height={32} alt="YSK Mint" />
                <span className="ysk-wordmark">
                  YSK<span>.MINT</span>
                </span>
              </LocaleLink>
            </div>

            <nav className="ysk-nav-links" aria-label={t("app.name")}>
              {EXPLORE_NAV.map(([href, key]) => (
                <LocaleLink key={href} to={href} className={`top-nav-link ${navOn(loc.pathname, href) ? "on" : ""}`}>
                  {t(key)}
                </LocaleLink>
              ))}
              <span className="nav-divider" aria-hidden="true" />
              <LocaleLink to="/me" className={`top-nav-link ${navOn(loc.pathname, "/me") ? "on" : ""}`}>
                {t("nav.me")}
              </LocaleLink>
              <span className="nav-divider" aria-hidden="true" />
              <a href={LAUNCH_URL} target="_blank" rel="noopener noreferrer" className="top-nav-link top-nav-mint">
                ✦ {t("nav.create")}
              </a>
              <a href={meshUrl} target="_blank" rel="noopener noreferrer" className="top-nav-link">
                {t("nav.mesh")}
              </a>
              <LocaleLink to="/settings" className={`top-nav-link ${navOn(loc.pathname, "/settings") ? "on" : ""}`}>
                {t("nav.settings")}
              </LocaleLink>
            </nav>

            <div className="ysk-nav-right">
              <ConnectBar onOpenSearch={() => setCmdOpen(true)} />
              <button
                type="button"
                className="ysk-mobile-btn"
                aria-label={t("nav.more")}
                aria-expanded={menuOpen}
                aria-controls="ysk-mobile-drawer"
                onClick={() => setMenuOpen((v) => !v)}
              >
                {menuOpen ? (
                  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <path d="M4.5 4.5L15.5 15.5M15.5 4.5L4.5 15.5" stroke="currentColor" strokeWidth="1.75" />
                  </svg>
                ) : (
                  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <path d="M3 5.5H17M3 10H17M3 14.5H17" stroke="currentColor" strokeWidth="1.75" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Hamburger Drawer (replaces bottom tab bar) */}
      {menuOpen ? (
        <>
          <button
            type="button"
            className="ysk-drawer-backdrop"
            aria-hidden="true"
            tabIndex={-1}
            onClick={() => setMenuOpen(false)}
          />
          <div id="ysk-mobile-drawer" className="ysk-mobile-drawer" role="dialog" aria-modal="true" aria-label={t("nav.more")}>
            <div className="arch-shell ysk-drawer-inner">
              <div className="ysk-drawer-tools">
                <button
                  type="button"
                  className="ghost-btn"
                  style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "0 12px" }}
                  onClick={() => {
                    setMenuOpen(false);
                    setCmdOpen(true);
                  }}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
                    <path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                  <span>{t("nav.search")}</span>
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => patchSettings({ theme: resolvedTheme === "dark" ? "light" : "dark" })}
                  aria-label={resolvedTheme === "dark" ? "Architectural Light" : "Obsidian Dark"}
                >
                  {resolvedTheme === "dark" ? (
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.9" />
                      <path
                        d="M12 3v2M12 19v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M3 12h2M19 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                      />
                    </svg>
                  ) : (
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
                    </svg>
                  )}
                </button>
                <label className="sr-only" htmlFor="mobile-lang-dd">
                  {t("nav.lang")}
                </label>
                <select
                  id="mobile-lang-dd"
                  className="lang-dd"
                  value={activeLang}
                  onChange={(e) => {
                    switchLocale(e.target.value as (typeof LOCALES)[number]["id"]);
                    setMenuOpen(false);
                  }}
                >
                  {LOCALES.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <p className="ysk-drawer-sec-title">{t("nav.lp")}</p>
                <div className="ysk-drawer-grid">
                  {EXPLORE_NAV.map(([href, key]) => (
                    <LocaleLink
                      key={href}
                      to={href}
                      className={`ysk-drawer-link ${navOn(loc.pathname, href) ? "on" : ""}`}
                      onClick={() => setMenuOpen(false)}
                    >
                      <span>{t(key)}</span>
                      <span aria-hidden="true">→</span>
                    </LocaleLink>
                  ))}
                </div>
              </div>

              <div>
                <p className="ysk-drawer-sec-title">{t("nav.create")}</p>
                <div className="ysk-drawer-grid">
                  {toolNav.map((item) =>
                    item.external ? (
                      <a
                        key={item.key}
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`ysk-drawer-link ${item.accent ? "ysk-drawer-link--accent" : ""}`}
                        onClick={() => setMenuOpen(false)}
                      >
                        <span>{item.accent ? `✦ ${t(item.key)}` : t(item.key)}</span>
                        <span aria-hidden="true">↗</span>
                      </a>
                    ) : (
                      <LocaleLink
                        key={item.key}
                        to={item.href}
                        className={`ysk-drawer-link ${navOn(loc.pathname, item.href) ? "on" : ""}`}
                        onClick={() => setMenuOpen(false)}
                      >
                        <span>{t(item.key)}</span>
                        <span aria-hidden="true">→</span>
                      </LocaleLink>
                    ),
                  )}
                </div>
              </div>

              <div>
                <p className="ysk-drawer-sec-title">{t("nav.legal")}</p>
                <div className="ysk-drawer-grid">
                  {LEGAL.map(([href, key]) => (
                    <LocaleLink
                      key={href}
                      to={href}
                      className={`ysk-drawer-link ${navOn(loc.pathname, href) ? "on" : ""}`}
                      onClick={() => setMenuOpen(false)}
                    >
                      <span>{t(key)}</span>
                    </LocaleLink>
                  ))}
                  <a href={GITHUB} target="_blank" rel="noreferrer" className="ysk-drawer-link" onClick={() => setMenuOpen(false)}>
                    <span>{t("nav.github")}</span>
                    <span aria-hidden="true">↗</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </>
      ) : null}

      <main className="stage">
        <Outlet />
      </main>

      <LiveDock />
      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />

      {/* Monumental 5-Column Obsidian Black Footer (matching ysk.hk) */}
      <footer className="ysk-footer">
        <div className="arch-shell">
          <div className="ysk-footer-grid">
            {/* Col 1: Brand, Contact & Trust Identity */}
            <div>
              <LocaleLink to="/" className="ysk-footer-brand">
                <img src="/logo.svg" alt="YSK Mint" width={36} height={36} />
                <span>
                  YSK<em>.MINT</em>
                </span>
              </LocaleLink>
              <p className="ysk-footer-desc">{t("app.tagline")}</p>
              <div className="ysk-footer-contact">
                <div>{t("about.location")}</div>
                <div>
                  <a href="https://wa.me/85261604242" target="_blank" rel="noopener noreferrer">
                    WhatsApp: +852 6160 4242
                  </a>
                </div>
                <div>
                  <a href="mailto:email@ysk.hk">email@ysk.hk</a>
                </div>
              </div>
              <div className="ysk-footer-badges">
                <div>{t("home.honesty")}</div>
                <div>mint.ysk.hk</div>
              </div>
            </div>

            {/* Col 2: On-Chain Markets */}
            <div className="ysk-footer-col">
              <h3>{t("nav.lp")}</h3>
              <ul className="ysk-footer-list">
                {EXPLORE_NAV.map(([href, key]) => (
                  <li key={href}>
                    <LocaleLink to={href} className={navOn(loc.pathname, href) ? "on" : ""}>
                      {t(key)}
                    </LocaleLink>
                  </li>
                ))}
              </ul>
            </div>

            {/* Col 3: Launch & Tools */}
            <div className="ysk-footer-col">
              <h3>{t("nav.create")}</h3>
              <ul className="ysk-footer-list">
                {toolNav.map((item) => (
                  <li key={item.key}>
                    {item.external ? (
                      <a href={item.href} target="_blank" rel="noopener noreferrer">
                        {t(item.key)} ↗
                      </a>
                    ) : (
                      <LocaleLink to={item.href} className={navOn(loc.pathname, item.href) ? "on" : ""}>
                        {t(item.key)}
                      </LocaleLink>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            {/* Col 4: YSK Ecosystem */}
            <div className="ysk-footer-col">
              <h3>{t("about.productsTitle")}</h3>
              <ul className="ysk-footer-list">
                {ECOSYSTEM_LINKS.map(([href, label]) => (
                  <li key={href}>
                    <a href={href} target="_blank" rel="noopener noreferrer">
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* Col 5: Legal, Open Machine Interfaces & Social */}
            <div className="ysk-footer-col">
              <h3>{t("nav.legal")}</h3>
              <ul className="ysk-footer-list">
                {LEGAL.map(([href, key]) => (
                  <li key={href}>
                    <LocaleLink to={href} className={navOn(loc.pathname, href) ? "on" : ""}>
                      {t(key)}
                    </LocaleLink>
                  </li>
                ))}
                <li className="ysk-footer-geo">
                  <a href="/llms.txt">llms.txt</a>
                  {" · "}
                  <a href="/sitemap.xml">sitemap.xml</a>
                  {" · "}
                  <a href="/robots.txt">robots.txt</a>
                </li>
              </ul>
              <div className="ysk-footer-social">
                <a href={GITHUB} target="_blank" rel="noopener noreferrer">
                  GitHub ↗
                </a>
                <a href="https://ysk.hk/" target="_blank" rel="noopener noreferrer">
                  ysk.hk ↗
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Monumental Infinite Footer Wordmark Marquee */}
        <div className="ysk-footer-marquee" aria-hidden="true">
          <div className="marquee-track marquee-track--slow" style={{ alignItems: "center" }}>
            <span className="ysk-footer-word">YSK MINT ·</span>
            <span className="ysk-footer-word ysk-footer-word--cobalt">ON-CHAIN ·</span>
            <span className="ysk-footer-word">YSK MINT ·</span>
            <span className="ysk-footer-word ysk-footer-word--cobalt">ON-CHAIN ·</span>
          </div>
        </div>

        <div className="ysk-footer-bottom">
          <div className="arch-shell ysk-footer-bottom-row">
            <div className="ysk-footer-meta">
              <span>© 2026 YSK Limited.</span>
              <LocaleLink to="/about" className="bot-powered">
                {t("app.poweredBy")}
              </LocaleLink>
              <FooterVersion />
            </div>
            {sessionChips.length ? (
              <div className="bot-session">
                {sessionChips.map((chip) => (
                  <span key={chip} className="bot-chip">
                    {chip}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </footer>
    </div>
  );
}
