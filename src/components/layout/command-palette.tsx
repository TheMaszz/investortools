"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "@base-ui/react/dialog";
import {
  ArrowRight,
  ChartLineUp,
  MagnifyingGlass,
  SquaresFour,
} from "@phosphor-icons/react";
import { NAV_ITEMS } from "@/config/nav";
import { NAV_ICONS } from "./nav-icons";
import { cn } from "@/lib/utils";

interface PaletteContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
}

const PaletteContext = createContext<PaletteContextValue | null>(null);

export function useCommandPalette() {
  const context = useContext(PaletteContext);
  if (!context) throw new Error("useCommandPalette must be used inside CommandPaletteProvider");
  return context;
}

export function CommandPaletteProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const value = useMemo(() => ({ open, setOpen }), [open]);
  return <PaletteContext.Provider value={value}>{children}</PaletteContext.Provider>;
}

interface PaletteItem {
  id: string;
  group: "page" | "ticker";
  label: string;
  hint: string;
  href: string;
  icon: ReactNode;
}

export function CommandPaletteDialog({ symbols }: { symbols: string[] }) {
  const { open, setOpen } = useCommandPalette();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  const items = useMemo<PaletteItem[]>(() => {
    const pages = NAV_ITEMS.map((item) => {
      const Icon = NAV_ICONS[item.href] ?? SquaresFour;
      return {
        id: `page:${item.href}`,
        group: "page" as const,
        label: item.label,
        hint: item.description,
        href: item.href,
        icon: <Icon size={16} aria-hidden />,
      };
    });
    const tickers = symbols.map((symbol) => ({
      id: `ticker:${symbol}`,
      group: "ticker" as const,
      label: symbol,
      hint: "เปิดหน้าวิเคราะห์หุ้น",
      href: `/tickers/${symbol}`,
      icon: <ChartLineUp size={16} aria-hidden />,
    }));
    return [...tickers, ...pages];
  }, [symbols]);

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(needle) || item.hint.toLowerCase().includes(needle),
    );
  }, [items, query]);

  const activeIndex = Math.min(active, Math.max(results.length - 1, 0));

  useEffect(() => {
    const node = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    node?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const go = useCallback(
    (item: PaletteItem) => {
      setOpen(false);
      router.push(item.href);
    },
    [router, setOpen],
  );

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((current) => (results.length ? (current + 1) % results.length : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((current) => (results.length ? (current - 1 + results.length) % results.length : 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const item = results[activeIndex];
      if (item) go(item);
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setQuery("");
          setActive(0);
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm transition-opacity duration-300 ease-base data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup
          aria-label="ค้นหาและไปยังหน้าต่าง ๆ"
          className="fixed top-24 left-1/2 z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground outline-none transition-[opacity,transform] duration-300 ease-base data-ending-style:-translate-y-2 data-ending-style:opacity-0 data-starting-style:-translate-y-2 data-starting-style:opacity-0"
        >
          <Dialog.Title className="sr-only">ค้นหา</Dialog.Title>
          <div className="flex items-center gap-3 border-b border-border px-4 py-3">
            <MagnifyingGlass size={18} className="shrink-0 text-muted-foreground" aria-hidden />
            <input
              autoFocus
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              placeholder="พิมพ์ชื่อหุ้นหรือชื่อหน้า"
              role="combobox"
              aria-expanded="true"
              aria-controls="palette-list"
              aria-activedescendant={results[activeIndex] ? `palette-${activeIndex}` : undefined}
              className="body-3 w-full bg-transparent text-foreground outline-none placeholder:text-muted-foreground"
            />
            <kbd className="caption-4 rounded-md border border-border bg-surface px-2 py-1 text-muted-foreground">
              Esc
            </kbd>
          </div>

          <ul
            ref={listRef}
            id="palette-list"
            role="listbox"
            className="max-h-80 overflow-y-auto p-2"
          >
            {results.length === 0 ? (
              <li className="body-6 px-4 py-6 text-center text-muted-foreground">
                ไม่พบรายการที่ตรงกับ &quot;{query}&quot; ลองพิมพ์ชื่อหุ้นที่ถืออยู่
              </li>
            ) : (
              results.map((item, index) => {
                const previous = results[index - 1];
                const showGroup = !previous || previous.group !== item.group;
                return (
                  <li key={item.id} role="presentation">
                    {showGroup ? (
                      <p className="caption-4 px-4 pt-3 pb-1 text-muted-foreground">
                        {item.group === "ticker" ? "หุ้นในพอร์ต" : "ไปที่หน้า"}
                      </p>
                    ) : null}
                    <button
                      type="button"
                      id={`palette-${index}`}
                      role="option"
                      aria-selected={index === activeIndex}
                      data-index={index}
                      onMouseMove={() => setActive(index)}
                      onClick={() => go(item)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left transition-colors duration-300 ease-base focus-ring",
                        index === activeIndex ? "bg-surface text-foreground" : "text-muted-foreground",
                      )}
                    >
                      <span className="shrink-0" aria-hidden>
                        {item.icon}
                      </span>
                      <span
                        className={cn(
                          "title-4 shrink-0 text-foreground",
                          item.group === "ticker" && "num",
                        )}
                      >
                        {item.label}
                      </span>
                      <span className="caption-5 min-w-0 flex-1 truncate">{item.hint}</span>
                      {index === activeIndex ? (
                        <ArrowRight size={14} className="shrink-0" aria-hidden />
                      ) : null}
                    </button>
                  </li>
                );
              })
            )}
          </ul>

          <div className="flex items-center gap-4 border-t border-border px-4 py-3">
            <span className="caption-5 text-muted-foreground">↑ ↓ เลือก</span>
            <span className="caption-5 text-muted-foreground">Enter เปิด</span>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
