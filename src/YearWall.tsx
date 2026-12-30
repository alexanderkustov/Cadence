import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PointerEvent as PE } from "react";
import {
  iso,
  monthLength,
  months,
  weekday,
  weekdays,
  segments,
  moved,
  duration,
  pretty,
  shift,
} from "./calendar";
import type { Category, PlanEvent, Point } from "./model";
import { palette } from "./model";
interface Props {
  year: number;
  today: string;
  events: PlanEvent[];
  categories: Category[];
  selected: string | null;
  create: (a: string, b: string, p: Point) => void;
  edit: (e: PlanEvent, p: Point) => void;
  change: (e: PlanEvent) => void;
  list: (date: string, p: Point) => void;
}
type Mode = "create" | "move" | "start" | "end";
type Drag = {
  mode: Mode;
  origin: string;
  at: string;
  e?: PlanEvent;
  x: number;
  y: number;
  active: boolean;
};
function range(g: Drag) {
  if (g.e) {
    if (g.mode === "move") return moved(g.e, g.origin, g.at);
    if (g.mode === "start")
      return { ...g.e, start: g.at <= g.e.end ? g.at : g.e.end };
    return { ...g.e, end: g.at >= g.e.start ? g.at : g.e.start };
  }
  return {
    start: g.origin < g.at ? g.origin : g.at,
    end: g.origin > g.at ? g.origin : g.at,
  };
}
export default function Calendar(p: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [capacity, cap] = useState(2),
    [drag, setDrag] = useState<Drag | null>(null),
    [tip, setTip] = useState<{ e: PlanEvent; p: Point } | null>(null),
    [cursor, setCursor] = useState("");
  const yearPrefix = iso(p.year, 0, 1).slice(0, 5);
  const focusDate = cursor.startsWith(yearPrefix)
    ? cursor
    : p.today.startsWith(yearPrefix)
      ? p.today
      : iso(p.year, 0, 1);
  useLayoutEffect(() => {
    const el = root.current!.querySelector(".monthrow")!;
    const obs = new ResizeObserver(([r]) =>
      cap(Math.max(1, Math.floor((r.contentRect.height - 18) / 15))),
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  useEffect(() => {
    setTip(null);
  }, [p.events, p.year]);
  useEffect(() => {
    function cancel(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setDrag(null);
        setTip(null);
      }
    }
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, []);
  function hit(x: number, y: number) {
    const el = root.current!;
    const row = Array.from(el.querySelectorAll<HTMLElement>(".daystrip")).find(
      (r) => {
        const b = r.getBoundingClientRect();
        return y >= b.top && y < b.bottom;
      },
    );
    if (!row) return "";
    const rect = row.getBoundingClientRect(),
      n = Math.floor(((x - rect.left) / rect.width) * 31) + 1,
      m = Number(row.dataset.month);
    return n > 0 && n <= monthLength(p.year, m) ? iso(p.year, m, n) : "";
  }
  function begin(ev: PE, mode: Mode, e?: PlanEvent) {
    if (ev.button !== 0) return;
    const d = hit(ev.clientX, ev.clientY);
    if (!d) return;
    ev.stopPropagation();
    ev.preventDefault();
    root.current!.setPointerCapture(ev.pointerId);
    setTip(null);
    setCursor(d);
    setDrag({
      mode,
      origin: d,
      at: d,
      e,
      x: ev.clientX,
      y: ev.clientY,
      active: false,
    });
  }
  function finish(ev: PE) {
    if (!drag) return;
    const g = { ...drag, at: hit(ev.clientX, ev.clientY) || drag.at },
      r = range(g),
      point = { x: ev.clientX, y: ev.clientY };
    setDrag(null);
    if (!g.e) p.create(r.start, r.end, point);
    else if (!g.active) p.edit(g.e, point);
    else if (r.start !== g.e.start || r.end !== g.e.end)
      p.change({ ...g.e, ...r });
  }
  const preview = drag ? range(drag) : null,
    items =
      drag?.active && drag.e
        ? p.events.map((e) => (e.id === drag.e!.id ? { ...e, ...preview } : e))
        : p.events;
  return (
    <div
      className="wall"
      ref={root}
      onPointerMove={(ev) => {
        if (drag) {
          const at = hit(ev.clientX, ev.clientY);
          const active =
            drag.active ||
            Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) > 3;
          if (at && (at !== drag.at || active !== drag.active))
            setDrag({ ...drag, at, active });
        }
      }}
      onPointerUp={finish}
      onPointerCancel={() => setDrag(null)}
      onLostPointerCapture={() => setDrag(null)}
    >
      <div className="ruler">
        <span>MONTH</span>
        <div>
          {Array.from({ length: 31 }, (_, i) => (
            <b key={i}>{i + 1}</b>
          ))}
        </div>
      </div>
      {months.map((name, m) => {
        const seg = segments(items, p.year, m),
          limit = monthLength(p.year, m);
        return (
          <div className="monthrow" key={name}>
            <h2>{name}</h2>
            <div className="daystrip" data-month={m}>
              {Array.from({ length: 31 }, (_, i) => {
                const d = i + 1,
                  s = iso(p.year, m, d);
                if (d > limit) return <div className="invalid" key={d} />;
                const w = weekday(s),
                  overflow = seg.filter(
                    (v) => v.first <= d && v.last >= d && v.lane >= capacity,
                  ).length;
                return (
                  <div
                    className={
                      "cell " +
                      ([0, 6].includes(w) ? "weekend " : "") +
                      (s < p.today ? "past " : "") +
                      (s === p.today ? "today " : "") +
                      (drag?.mode === "create" &&
                      preview &&
                      preview.start <= s &&
                      preview.end >= s
                        ? "marked"
                        : "")
                    }
                    key={d}
                  >
                    <button
                      data-date={s}
                      aria-label={pretty(s)}
                      tabIndex={s === focusDate ? 0 : -1}
                      onFocus={() => setCursor(s)}
                      onPointerDown={(ev) => begin(ev, "create")}
                      onClick={(ev) => {
                        if (ev.detail === 0)
                          p.create(s, s, {
                            x: ev.currentTarget.getBoundingClientRect().x,
                            y: ev.currentTarget.getBoundingClientRect().y,
                          });
                      }}
                      onKeyDown={(ev) => {
                        const n =
                          ev.key === "ArrowDown"
                            ? 1
                            : ev.key === "ArrowUp"
                              ? -1
                              : 0;
                        let target = "";
                        if (n && m + n >= 0 && m + n < 12)
                          target = iso(
                            p.year,
                            m + n,
                            Math.min(d, monthLength(p.year, m + n)),
                          );
                        if (
                          ev.altKey &&
                          ["ArrowLeft", "ArrowRight"].includes(ev.key)
                        )
                          target = shift(s, ev.key === "ArrowRight" ? 1 : -1);
                        if (target) {
                          ev.preventDefault();
                          ev.stopPropagation();
                          root.current
                            ?.querySelector<HTMLButtonElement>(
                              '[data-date="' + target + '"]',
                            )
                            ?.focus();
                        }
                      }}
                    >
                      <span>{weekdays[w]}</span>
                    </button>
                    {overflow > 0 && (
                      <button
                        className="more"
                        aria-label={"Show all events for " + s}
                        onClick={(ev) =>
                          p.list(s, { x: ev.clientX, y: ev.clientY })
                        }
                      >
                        +{overflow}
                      </button>
                    )}
                  </div>
                );
              })}
              <div className="bands">
                {seg
                  .filter((v) => v.lane < capacity)
                  .map(({ e, first, last, lane }) => {
                    const color =
                      e.color ??
                      p.categories.find((c) => c.id === e.category)?.color ??
                      p.categories[0]?.color ??
                      palette[0];
                    return (
                      <button
                        key={e.id}
                        className={
                          "band " + (p.selected === e.id ? "selected" : "")
                        }
                        style={
                          {
                            gridColumn: first + " / " + (last + 1),
                            gridRow: lane + 1,
                            "--ink": color,
                            borderTopLeftRadius:
                              e.start >= iso(p.year, m, 1) ? 5 : 0,
                            borderTopRightRadius:
                              e.end <= iso(p.year, m, limit) ? 5 : 0,
                          } as React.CSSProperties
                        }
                        aria-label={
                          e.title +
                          ", " +
                          pretty(e.start) +
                          " to " +
                          pretty(e.end)
                        }
                        onPointerEnter={(ev) => {
                          if (!drag)
                            setTip({ e, p: { x: ev.clientX, y: ev.clientY } });
                        }}
                        onPointerLeave={() => setTip(null)}
                        onPointerDown={(ev) => begin(ev, "move", e)}
                        onClick={(ev) => {
                          if (ev.detail === 0)
                            p.edit(e, {
                              x: ev.currentTarget.getBoundingClientRect().x,
                              y: ev.currentTarget.getBoundingClientRect().y,
                            });
                        }}
                      >
                        {e.start >= iso(p.year, m, 1) && (
                          <i
                            className="handle left"
                            onPointerDown={(ev) => begin(ev, "start", e)}
                          />
                        )}
                        <span>{e.title}</span>
                        {e.end <= iso(p.year, m, limit) && (
                          <i
                            className="handle right"
                            onPointerDown={(ev) => begin(ev, "end", e)}
                          />
                        )}
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>
        );
      })}
      {tip && !drag && (
        <div
          role="tooltip"
          className="tooltip"
          style={{
            left: Math.min(innerWidth - 265, tip.p.x + 10),
            top: Math.min(innerHeight - 130, tip.p.y + 18),
          }}
        >
          <b>{tip.e.title}</b>
          <small>
            {pretty(tip.e.start)} – {pretty(tip.e.end)} ·{" "}
            {duration(tip.e.start, tip.e.end)}{" "}
            {tip.e.start === tip.e.end ? "day" : "days"}
          </small>
          {tip.e.notes && <p>{tip.e.notes}</p>}
        </div>
      )}
    </div>
  );
}
