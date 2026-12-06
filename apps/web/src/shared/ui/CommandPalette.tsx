import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { CHAINS } from "@ysk-mint/config";
import { detectAddrKind, KIND_ICON, shortAddr, type AddrKind } from "../../lib/addrKind.ts";
import { domainNames, type DomainHit } from "../../lib/domainNames/index.ts";
import { localePath } from "../../lib/locale.ts";
import { encodeWatch } from "../../lib/shareSet.ts";
import { TOKEN_CATALOG } from "../../lib/tokenRegistry.ts";
import { nameLooksLikeUsEquity } from "../../lib/tokenizedEquity.ts";
import { useResolvedTheme, useUserSettings } from "../../lib/userSettings.ts";

type CmdAction = {
  id: string;
  group: "peek" | "tokens" | "nav";
  title: string;
  subtitle: string;
  tag: string;
  icon?: string;
  glyph?: string;
  run: () => void;
};

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const nav = useNavigate();
  const resolvedTheme = useResolvedTheme();
  const patchSettings = useUserSettings((s) => s.patch);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [domainHit, setDomainHit] = useState<DomainHit | null>(null);
  const [resolving, setResolving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQ("");
    setActive(0);
    setDomainHit(null);
    const id = window.setTimeout(() => inputRef.current?.focus(), 10);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    const raw = q.trim();
    if (!open || !raw || !domainNames.looksLikeName(raw)) {
      setDomainHit(null);
      setResolving(false);
      return;
    }
    let cancelled = false;
    setResolving(true);
    const timer = window.setTimeout(() => {
      void domainNames
        .resolve(raw)
        .then((hit) => {
          if (!cancelled) setDomainHit(hit);
        })
        .finally(() => {
          if (!cancelled) setResolving(false);
        });
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, q]);

  const goPeek = (kind: AddrKind, value: string, label?: string) => {
    const encoded = encodeWatch({
      name: label || shortAddr(kind, value),
      addrs: [{ kind, value }],
    });
    onClose();
    nav(`${localePath("/me")}#w=${encoded}`);
    window.setTimeout(() => window.dispatchEvent(new HashChangeEvent("hashchange")), 0);
  };

  const items = useMemo<CmdAction[]>(() => {
    const raw = q.trim();
    const lower = raw.toLowerCase();
    const out: CmdAction[] = [];

    if (raw) {
      const addrHit = detectAddrKind(raw);
      if (addrHit.ok && addrHit.kind) {
        const k = addrHit.kind;
        out.push({
          id: `peek-${k}-${addrHit.value}`,
          group: "peek",
          title: `${t("me.peek")} · ${shortAddr(k, addrHit.value)}`,
          subtitle: addrHit.value,
          tag: k.toUpperCase(),
          icon: KIND_ICON[k],
          run: () => goPeek(k, addrHit.value),
        });
        if (k === "evm") {
          out.push({
            id: `mkt-addr-${addrHit.value}`,
            group: "peek",
            title: `${t("nav.lp")} · ${shortAddr(k, addrHit.value)}`,
            subtitle: t("lp.search"),
            tag: t("nav.lp"),
            glyph: "⌕",
            run: () => {
              onClose();
              nav(`${localePath("/")}?q=${encodeURIComponent(addrHit.value)}`);
            },
          });
        }
      } else if (addrHit.ok && addrHit.candidates?.length) {
        for (const k of addrHit.candidates) {
          out.push({
            id: `peek-${k}-${addrHit.value}`,
            group: "peek",
            title: `${t("me.peek")} · ${shortAddr(k, addrHit.value)}`,
            subtitle: addrHit.value,
            tag: k.toUpperCase(),
            icon: KIND_ICON[k],
            run: () => goPeek(k, addrHit.value),
          });
        }
      }
      if (domainHit) {
        out.push({
          id: `domain-${domainHit.kind}-${domainHit.address}`,
          group: "peek",
          title: `${domainHit.name} → ${shortAddr(domainHit.kind, domainHit.address)}`,
          subtitle: domainHit.address,
          tag: t("me.peek"),
          icon: KIND_ICON[domainHit.kind],
          run: () => goPeek(domainHit.kind, domainHit.address, domainHit.name),
        });
      }
    }

    // Deduplicated token catalog hits
    const seenSym = new Set<string>();
    for (const tok of TOKEN_CATALOG) {
      if (seenSym.size >= (lower ? 8 : 5)) break;
      const symLow = tok.symbol.toLowerCase();
      const nameLow = tok.name.toLowerCase();
      const addrLow = (tok.address ?? "").toLowerCase();
      if (lower) {
        if (!symLow.includes(lower) && !nameLow.includes(lower) && (!addrLow || !addrLow.includes(lower))) continue;
      } else if (!["ETH", "BTC", "SOL", "USDC", "ADA", "NEAR"].includes(tok.symbol)) {
        continue;
      }
      const dedupeKey = `${tok.symbol.toUpperCase()}:${nameLooksLikeUsEquity(tok.symbol, tok.name) ? "eq" : "tok"}`;
      if (seenSym.has(dedupeKey)) continue;
      seenSym.add(dedupeKey);
      const chain = Object.values(CHAINS).find((c) => c.chainId === tok.chainId);
      const isEq = nameLooksLikeUsEquity(tok.symbol, tok.name);
      out.push({
        id: `tok-${tok.id}`,
        group: "tokens",
        title: `${tok.symbol} · ${tok.name}`,
        subtitle: chain ? `${chain.name}${tok.address ? ` · ${tok.address.slice(0, 8)}…` : ""}` : tok.vm.toUpperCase(),
        tag: isEq ? t("nav.stocks") : t("nav.lp"),
        icon: tok.icon,
        run: () => {
          onClose();
          nav(`${localePath(isEq ? "/stocks" : "/")}?q=${encodeURIComponent(tok.symbol)}`);
        },
      });
    }

    const pages: Array<{ id: string; href: string; label: string; sub: string; glyph: string }> = [
      { id: "lp", href: "/", label: t("nav.lp"), sub: t("lp.hint"), glyph: "📊" },
      { id: "create", href: "/create", label: t("nav.create"), sub: t("wizard.hint"), glyph: "✦" },
      { id: "me", href: "/me", label: t("nav.me"), sub: t("app.tagline"), glyph: "💼" },
      { id: "stocks", href: "/stocks", label: t("nav.stocks"), sub: t("stocks.hint"), glyph: "📈" },
      { id: "lend", href: "/lend", label: t("nav.lend"), sub: t("lend.hint"), glyph: "🏦" },
      { id: "scale", href: "/scale/eth/btc", label: t("nav.scale"), sub: t("scale.hint"), glyph: "⚖" },
      { id: "transfer", href: "/transfer", label: t("nav.transfer"), sub: t("transfer.body"), glyph: "⇄" },
      { id: "settings", href: "/settings", label: t("nav.settings"), sub: t("settings.hint"), glyph: "⚙" },
    ];

    for (const p of pages) {
      if (lower && !p.label.toLowerCase().includes(lower) && !p.id.includes(lower)) continue;
      out.push({
        id: `nav-${p.id}`,
        group: "nav",
        title: p.label,
        subtitle: p.sub,
        tag: "→",
        glyph: p.glyph,
        run: () => {
          onClose();
          nav(localePath(p.href));
        },
      });
    }

    if (!lower || "dark light theme 主題 深色 淺色".includes(lower)) {
      const nextTheme = resolvedTheme === "dark" ? "light" : "dark";
      out.push({
        id: "toggle-theme",
        group: "nav",
        title: nextTheme === "dark" ? "Obsidian Pro Dark" : "Daylight Crisp Light",
        subtitle: t("nav.settings"),
        tag: nextTheme.toUpperCase(),
        glyph: nextTheme === "dark" ? "☾" : "☀",
        run: () => {
          patchSettings({ theme: nextTheme });
          onClose();
        },
      });
    }

    return out;
  }, [domainHit, nav, onClose, patchSettings, q, resolvedTheme, t]);

  useEffect(() => {
    setActive(0);
  }, [q, domainHit]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActive((n) => Math.min(Math.max(0, items.length - 1), n + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActive((n) => Math.max(0, n - 1));
      } else if (e.key === "Enter" && items[active]) {
        e.preventDefault();
        items[active].run();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, items, onClose, open]);

  if (!open) return null;

  const groups: Array<{ key: CmdAction["group"]; label: string }> = [
    { key: "peek", label: t("me.peek") },
    { key: "tokens", label: t("nav.lp") },
    { key: "nav", label: t("app.name") },
  ];

  let flatIdx = -1;

  return createPortal(
    <div
      className="cmd-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cmd-dialog" role="dialog" aria-modal="true" aria-label={t("nav.search")}>
        <div className="cmd-input-bar">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ color: "var(--text-muted)", flexShrink: 0 }}>
            <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
            <path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <input
            ref={inputRef}
            className="cmd-input"
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={`${t("nav.search")} (ENS / .sol / .skr / 0x…)`}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
          {resolving ? <i className="live-spin" /> : null}
          <button type="button" className="cmd-kbd" onClick={onClose}>
            ESC
          </button>
        </div>
        <div className="cmd-list" role="listbox">
          {items.length === 0 ? (
            <p className="me-card-empty">{t("lp.emptyFilter")}</p>
          ) : (
            groups.map((g) => {
              const sub = items.filter((it) => it.group === g.key);
              if (!sub.length) return null;
              return (
                <div key={g.key}>
                  <p className="cmd-group-label">{g.label}</p>
                  {sub.map((it) => {
                    flatIdx += 1;
                    const idx = flatIdx;
                    return (
                      <button
                        key={it.id}
                        type="button"
                        role="option"
                        aria-selected={idx === active}
                        className={`cmd-item${idx === active ? " is-active" : ""}`}
                        onMouseEnter={() => setActive(idx)}
                        onClick={it.run}
                      >
                        <span className="cmd-item-ico">
                          {it.icon ? <img src={it.icon} alt="" /> : <span>{it.glyph ?? "•"}</span>}
                        </span>
                        <span className="cmd-item-meta">
                          <b>{it.title}</b>
                          <span>{it.subtitle}</span>
                        </span>
                        <span className="cmd-item-tag">{it.tag}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
