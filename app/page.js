"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DELIVERY_FEE, DROP_POINTS, VENDORS, naira } from "../lib/data";

const COLORS = { blue: "#2F5BD3", yellow: "#F3CF1E", pink: "#F2A9C2" };
const BADGE_TEXT = { blue: "#FFFFFF", yellow: "#111111", pink: "#111111" };

/* ---------- Connection to the server (and through it, the robot) ---------- */

function useRobotSocket() {
  const wsRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const [robotOnline, setRobotOnline] = useState(false);
  const [order, setOrder] = useState(null);
  const [error, setError] = useState(null);
  const [vel, setVel] = useState({ speed: 0.5, turn: 1.0 });

  useEffect(() => {
    let closed = false;
    let retry;

    function connect() {
      const proto = window.location.protocol === "https:" ? "wss" : "ws";
      const ws = new WebSocket(`${proto}://${window.location.host}/ws?role=app`);
      wsRef.current = ws;
      ws.onopen = () => setConnected(true);
      ws.onmessage = (e) => {
        const msg = JSON.parse(e.data);
        if (msg.type === "state") {
          setRobotOnline(msg.robotOnline);
          setOrder(msg.order);
          if (typeof msg.speed === "number") setVel({ speed: msg.speed, turn: msg.turn });
        }
        if (msg.type === "error") setError(msg.message);
      };
      ws.onclose = () => {
        setConnected(false);
        if (!closed) retry = setTimeout(connect, 1500);
      };
    }

    connect();
    return () => {
      closed = true;
      clearTimeout(retry);
      wsRef.current?.close();
    };
  }, []);

  const send = useCallback((msg) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
  }, []);

  return { connected, robotOnline, order, error, setError, send, vel };
}

/* ---------- Small icons ---------- */

function Icon({ d, size = 20, color = "currentColor", width = 2.2 }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}
const BACK = "M15 6l-6 6 6 6";
const NEXT = "M9 6l6 6-6 6";
const CHECK = "M5 12l5 5 9-10";

/* ---------- Screens ---------- */

function Home({ robotOnline, connected, dropPoint, onVendor, onTrack, hasOrder }) {
  return (
    <div className="shell">
      <div className="pad" style={{ display: "flex", flexDirection: "column", gap: 20, paddingTop: 28 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div className="chips">
            <div className="chip-bar" style={{ background: COLORS.blue }} />
            <div className="chip-bar" style={{ background: COLORS.yellow }} />
            <div className="chip-bar" style={{ background: COLORS.pink }} />
            <span className="display" style={{ fontSize: 16, marginLeft: 6, letterSpacing: "-0.02em" }}>CampusBot</span>
          </div>
        </div>
        <div>
          <p className="eyebrow" style={{ color: COLORS.blue, marginBottom: 6 }}>Deliver to</p>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 17, fontWeight: 600 }}>
            <Icon d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z" size={18} width={2} />
            {dropPoint.name}
          </div>
        </div>
        <h1 className="display" style={{ margin: 0, fontSize: 40, lineHeight: 1.02 }}>
          Hungry?<br />The robot is on standby.
        </h1>
        <div className="status">
          <span className="dot" style={{ background: !connected ? "#A9A9A5" : robotOnline ? "#7BD88F" : COLORS.yellow }} />
          {!connected ? "Connecting to the server…" : robotOnline ? "Robot 01 is free at Iya Moria" : "Robot 01 offline. Orders still run in demo mode."}
        </div>
      </div>

      <div style={{ padding: "4px 20px 0" }}>
        <p className="eyebrow muted" style={{ marginBottom: 12 }}>Order from</p>
        <div>
          {VENDORS.map((v) => (
            <button key={v.id} className="vendor" style={{ borderTopColor: COLORS[v.color] }} onClick={() => onVendor(v.id)}>
              <span className="vendor-badge" style={{ background: COLORS[v.color], color: BADGE_TEXT[v.color] }}>{v.initials}</span>
              <span style={{ flex: 1 }}>
                <span className="vendor-name" style={{ display: "block" }}>{v.name}</span>
                <span className="vendor-tag" style={{ display: "block" }}>{v.tagline}</span>
              </span>
              <span style={{ fontSize: 13, fontWeight: 600 }}>{v.minutes} min</span>
            </button>
          ))}
        </div>
      </div>

      <div className="spacer" />
      <div style={{ padding: "16px 20px 24px", display: "flex", gap: 10 }}>
        <button className="outline-btn" onClick={onTrack} disabled={!hasOrder} style={{ opacity: hasOrder ? 1 : 0.4 }}>
          Track an order
        </button>
      </div>
    </div>
  );
}

function Menu({ vendor, cart, setQty, onBack, onCheckout }) {
  const [tab, setTab] = useState(vendor.categories[0]);
  const items = vendor.menu.filter((m) => m.category === tab);
  const count = Object.values(cart).reduce((a, b) => a + b, 0);
  const total = vendor.menu.reduce((sum, m) => sum + (cart[m.id] || 0) * m.price, 0);

  return (
    <div className="shell">
      <div className="hero-blue" style={{ background: COLORS[vendor.color], color: BADGE_TEXT[vendor.color] }}>
        <button className="iconbtn" aria-label="Back" onClick={onBack}><Icon d={BACK} /></button>
        <p className="eyebrow" style={{ margin: "20px 0 6px", color: vendor.color === "blue" ? COLORS.yellow : "#111111" }}>
          Open now · {vendor.minutes} min by robot
        </p>
        <h1 className="display" style={{ margin: 0, fontSize: 44, lineHeight: 1 }}>{vendor.name}</h1>
        <p style={{ margin: "8px 0 0", fontSize: 15, color: vendor.color === "blue" ? "#DCE4FB" : "#111111" }}>{vendor.about}</p>
      </div>

      <div className="tabs" role="tablist">
        {vendor.categories.map((c) => (
          <button key={c} role="tab" aria-selected={tab === c} className={`tab ${tab === c ? "on" : ""}`} onClick={() => setTab(c)}>{c}</button>
        ))}
      </div>

      <div style={{ padding: "8px 20px 0" }}>
        {items.map((m) => {
          const q = cart[m.id] || 0;
          return (
            <div className="item" key={m.id}>
              <div style={{ flex: 1 }}>
                <div className="item-name">{m.name}</div>
                <div className="item-note">{m.note}</div>
                <div className="item-price">{naira(m.price)}</div>
              </div>
              {q === 0 ? (
                <button className="add" aria-label={`Add ${m.name}`} onClick={() => setQty(m.id, 1)}>+</button>
              ) : (
                <div className="stepper">
                  <button aria-label={`Remove one ${m.name}`} onClick={() => setQty(m.id, q - 1)}>−</button>
                  <span aria-live="polite">{q}</span>
                  <button className="plus" aria-label={`Add one ${m.name}`} onClick={() => setQty(m.id, q + 1)}>+</button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="spacer" />
      <div className="sticky-foot">
        <button className="bar-btn" disabled={count === 0} onClick={onCheckout}>
          <span>{count} {count === 1 ? "item" : "items"} · {naira(total)}</span>
          <span style={{ display: "flex", alignItems: "center", gap: 8 }}>Checkout <Icon d={NEXT} size={18} /></span>
        </button>
      </div>
    </div>
  );
}

function Checkout({ vendor, cart, dropId, setDropId, phone, setPhone, onBack, onPlace, connected }) {
  const lines = vendor.menu.filter((m) => cart[m.id]);
  const count = lines.reduce((a, m) => a + cart[m.id], 0);
  const subtotal = lines.reduce((a, m) => a + cart[m.id] * m.price, 0);
  const phoneOk = phone.replace(/\D/g, "").length >= 10;

  return (
    <div className="shell pad">
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <button className="iconbtn" aria-label="Back to menu" onClick={onBack}><Icon d={BACK} /></button>
        <h1 className="display" style={{ margin: 0, fontSize: 30 }}>Checkout</h1>
      </div>

      <fieldset style={{ border: "none", padding: 0, margin: "22px 0 0" }}>
        <legend className="eyebrow" style={{ color: COLORS.blue, marginBottom: 10, padding: 0 }}>Where should the robot meet you?</legend>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {DROP_POINTS.map((p) => (
            <label key={p.id} className={`option ${dropId === p.id ? "on" : ""}`}>
              <input type="radio" name="drop" checked={dropId === p.id} onChange={() => setDropId(p.id)} />
              <span className="radio" />
              <span style={{ flex: 1 }}>
                <span style={{ display: "block", fontWeight: 600, fontSize: 15 }}>{p.name}</span>
                <span style={{ display: "block", fontSize: 13, color: "#6B6B68" }}>{p.note}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <label htmlFor="phone" className="eyebrow" style={{ color: COLORS.blue, margin: "18px 0 8px", display: "block" }}>Your phone number</label>
      <input id="phone" className="field" type="tel" inputMode="tel" autoComplete="tel" placeholder="0803 000 0000" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <p className="muted" style={{ margin: "6px 0 0", fontSize: 13 }}>Your unlock code is shown in the app when the robot arrives.</p>

      <div className="spacer" style={{ minHeight: 20 }} />
      <div className="summary">
        <div className="row"><span>{vendor.name} · {count} {count === 1 ? "item" : "items"}</span><span>{naira(subtotal)}</span></div>
        <div className="row"><span>Robot delivery</span><span>{naira(DELIVERY_FEE)}</span></div>
        <div className="row" style={{ fontWeight: 700, fontSize: 17 }}><span>Total</span><span>{naira(subtotal + DELIVERY_FEE)}</span></div>
      </div>
      <button
        className="primary"
        style={{ marginTop: 14 }}
        disabled={!phoneOk || count === 0 || !connected}
        onClick={() =>
          onPlace({
            vendor: vendor.name,
            items: lines.map((m) => ({ name: m.name, qty: cart[m.id], price: m.price })),
            total: subtotal + DELIVERY_FEE,
            dropPoint: DROP_POINTS.find((p) => p.id === dropId)?.name,
            phone,
          })
        }
      >
        {connected ? "Place order and send robot" : "Connecting…"}
      </button>
      {!phoneOk && <p className="muted" style={{ margin: "8px 0 0", fontSize: 13, textAlign: "center" }}>Add your phone number to place the order.</p>}
    </div>
  );
}

const STAGES = [
  { id: "placed", title: "Order placed" },
  { id: "robot_started", title: "Robot started" },
  { id: "picked_up", title: "Picked up, lid locked" },
  { id: "on_the_way", title: "On the way" },
  { id: "arrived", title: "Arrived" },
];

// The robot is driven with the same keys as ROS 2 teleop_twist_keyboard:
//    u    i    o
//    j    k    l
//    m    ,    .
// Hold a key to keep moving (it is resent every 200 ms), let go to stop (k).
const TELEOP_PAD = [
  { key: "u", label: "Forward and turn left", d: "M17 17L7 7M7 15V7h8" },
  { key: "i", label: "Forward", d: "M12 19V5M5 12l7-7 7 7" },
  { key: "o", label: "Forward and turn right", d: "M7 17L17 7M9 7h8v8" },
  { key: "j", label: "Turn left on the spot", d: "M4 12a8 8 0 1 0 2.4-5.7M4 4v5h5" },
  { key: "k", label: "Stop" },
  { key: "l", label: "Turn right on the spot", d: "M20 12a8 8 0 1 1-2.4-5.7M20 4v5h-5" },
  { key: "m", label: "Back and turn", d: "M17 7L7 17M7 9v8h8" },
  { key: ",", label: "Back", d: "M12 5v14M5 12l7 7 7-7" },
  { key: ".", label: "Back and turn the other way", d: "M7 7l10 10M17 9v8H9" },
];
const MOVE_KEYS = ["u", "i", "o", "j", "l", "m", ",", "."];
const SPEED_KEYS = ["q", "z", "w", "x", "e", "c"];
const ARROW_ALIASES = { ArrowUp: "i", ArrowDown: ",", ArrowLeft: "j", ArrowRight: "l" };

function TeleopButton({ k, label, d, send }) {
  const timer = useRef(null);
  const [active, setActive] = useState(false);

  const start = (e) => {
    e.preventDefault();
    setActive(true);
    send({ type: "teleop", key: k });
    clearInterval(timer.current);
    timer.current = setInterval(() => send({ type: "teleop", key: k }), 200);
  };
  const stop = () => {
    if (!timer.current) return;
    clearInterval(timer.current);
    timer.current = null;
    setActive(false);
    send({ type: "teleop", key: "k" });
  };
  useEffect(() => () => clearInterval(timer.current), []);

  return (
    <button
      className={`drive ${active ? "active" : ""}`}
      aria-label={`${label} (key ${k})`}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Icon d={d} size={24} color="#F5F5F2" width={2.4} />
      <span className="keycap" aria-hidden="true">{k}</span>
    </button>
  );
}

function SpeedRow({ name, down, up, send }) {
  return (
    <div className="speed-row">
      <span className="speed-name">{name}</span>
      <button className="speed-btn" aria-label={`${name} slower (key ${down})`} onClick={() => send({ type: "teleop", key: down })}>
        −<span className="keycap dark" aria-hidden="true">{down}</span>
      </button>
      <button className="speed-btn" aria-label={`${name} faster (key ${up})`} onClick={() => send({ type: "teleop", key: up })}>
        +<span className="keycap dark" aria-hidden="true">{up}</span>
      </button>
    </div>
  );
}

function Tracking({ order, robotOnline, send, onHome, vel }) {
  const idx = STAGES.findIndex((s) => s.id === order.stage);
  const notes = {
    placed: `${order.vendor} accepted`,
    robot_started: "Robot 01 left base",
    picked_up: `At ${order.vendor}`,
    on_the_way: `To ${order.dropPoint}`,
    arrived: "Enter your code",
  };
  const minutes = Math.max(1, 8 - idx * 2);

  // On a laptop the real teleop keys work: u i o j k l m , . and q z w x e c.
  // Arrow keys also work (up = i, down = ",", left = j, right = l).
  useEffect(() => {
    const keyFor = (e) => ARROW_ALIASES[e.key] || e.key;
    const down = (e) => {
      if (e.target instanceof HTMLInputElement) return;
      const k = keyFor(e);
      if (MOVE_KEYS.includes(k) || SPEED_KEYS.includes(k) || k === "k" || k === " ") {
        e.preventDefault();
        send({ type: "teleop", key: k === " " ? "k" : k });
      }
    };
    const up = (e) => {
      if (MOVE_KEYS.includes(keyFor(e))) send({ type: "teleop", key: "k" });
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [send]);

  return (
    <div className="shell">
      <div className="hero-dark">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <button className="iconbtn" aria-label="Home" onClick={onHome}><Icon d={BACK} /></button>
          <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 500, color: "#A9A9A5" }}>
            <span className="dot" style={{ width: 8, height: 8, background: robotOnline ? "#7BD88F" : COLORS.yellow }} />
            {robotOnline ? "Robot connected" : "Demo mode, robot offline"}
          </span>
        </div>
        <p className="eyebrow" style={{ margin: "20px 0 6px", color: COLORS.yellow }}>Order #{order.id} · Robot 01</p>
        <h1 className="display" style={{ margin: 0, fontSize: 38, lineHeight: 1.02 }}>
          {order.stage === "placed" || order.stage === "robot_started" ? "Your robot is heading out." : "Your food is on the way."}
        </h1>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 14 }}>
          <span className="display" style={{ fontSize: 56, color: COLORS.yellow, lineHeight: 1 }}>{minutes}</span>
          <span style={{ fontSize: 15, color: "#A9A9A5" }}>{minutes === 1 ? "minute" : "minutes"} to {order.dropPoint}</span>
        </div>
      </div>

      <ol style={{ listStyle: "none", margin: 0, padding: "16px 20px 0" }} aria-label="Delivery progress">
        {STAGES.map((s, i) => {
          const st = i < idx || order.stage === "delivered" ? "done" : i === idx ? "now" : "next";
          return (
            <li className="step" key={s.id}>
              <span className={`mark ${st}`}>{st === "done" && <Icon d={CHECK} size={12} color="#F5F5F2" width={3.5} />}</span>
              <span className="step-title" style={{ color: st === "now" ? COLORS.blue : st === "next" ? "#6B6B68" : "#111111" }}>{s.title}</span>
              <span className="step-note">{notes[s.id]}</span>
            </li>
          );
        })}
      </ol>

      <div className="spacer" />
      <div style={{ margin: "16px 20px 20px", borderTop: `3px solid ${COLORS.blue}`, paddingTop: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
          <p className="eyebrow" style={{ color: COLORS.blue }}>Guide the robot</p>
          <p style={{ margin: 0, fontSize: 13, fontWeight: 600 }} aria-live="polite">
            {vel.speed.toFixed(2)} m/s · {vel.turn.toFixed(2)} rad/s
          </p>
        </div>
        <p className="muted" style={{ margin: "4px 0 12px", fontSize: 13, lineHeight: 1.4 }}>
          ROS 2 teleop keys. Hold to drive, let go to stop.
        </p>
        <div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
          <div className="pad-grid">
            {TELEOP_PAD.map((b) =>
              b.key === "k" ? (
                <button key="k" className="drive stop" aria-label="Stop (key k)" onClick={() => send({ type: "teleop", key: "k" })}>
                  STOP<span className="keycap dark" aria-hidden="true">k</span>
                </button>
              ) : (
                <TeleopButton key={b.key} k={b.key} label={b.label} d={b.d} send={send} />
              )
            )}
          </div>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
            <SpeedRow name="All" down="z" up="q" send={send} />
            <SpeedRow name="Move" down="x" up="w" send={send} />
            <SpeedRow name="Turn" down="c" up="e" send={send} />
          </div>
        </div>
        <button className="primary" style={{ marginTop: 16 }} onClick={() => send({ type: "arrived" })}>
          The robot reached me
        </button>
      </div>
    </div>
  );
}

function Arrived({ order, send, error, onDone }) {
  const delivered = order.stage === "delivered";
  return (
    <div className="shell pad yellow">
      <button className="iconbtn" aria-label="Home" onClick={onDone}><Icon d={BACK} /></button>
      <p className="eyebrow" style={{ margin: "32px 0 8px", fontWeight: 700 }}>Robot 01 · {order.dropPoint}</p>
      <h1 className="display" style={{ margin: 0, fontSize: 52, lineHeight: 0.98, letterSpacing: "-0.04em" }}>
        {delivered ? "Lid open. Enjoy!" : "Your robot is here."}
      </h1>
      <p style={{ margin: "14px 0 0", fontSize: 17, lineHeight: 1.4 }}>
        {delivered
          ? `Take your ${order.vendor} order out of the robot. It will head back once the lid is closed.`
          : "Tap unlock, or type this code on the robot. The lid only opens for you."}
      </p>

      {!delivered && (
        <>
          <p className="eyebrow" style={{ margin: "32px 0 10px", fontWeight: 700 }}>Your unlock code</p>
          <div className="digits" aria-label={`Unlock code ${order.code.split("").join(" ")}`}>
            {order.code.split("").map((d, i) => <span className="digit" key={i} aria-hidden="true">{d}</span>)}
          </div>
        </>
      )}

      <div className="spacer" />
      {delivered ? (
        <button className="black-btn" onClick={onDone}>New order</button>
      ) : (
        <button className="black-btn" onClick={() => send({ type: "unlock", code: order.code })}>
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#F5F5F2" strokeWidth="2.2"><rect x="5" y="11" width="14" height="9" /><path d="M8 11V8a4 4 0 0 1 7.5-2" /></svg>
          Unlock the lid
        </button>
      )}
      {error && <p role="alert" style={{ margin: "12px 0 0", fontSize: 14, fontWeight: 600, textAlign: "center" }}>{error}</p>}
    </div>
  );
}

/* ---------- The app ---------- */

export default function Page() {
  const { connected, robotOnline, order, error, setError, send, vel } = useRobotSocket();
  const [screen, setScreen] = useState("home");
  const [vendorId, setVendorId] = useState(VENDORS[0].id);
  const [carts, setCarts] = useState({});
  const [dropId, setDropId] = useState(DROP_POINTS[0].id);
  const [phone, setPhone] = useState("");

  const vendor = useMemo(() => VENDORS.find((v) => v.id === vendorId), [vendorId]);
  const cart = carts[vendorId] || {};
  const setQty = (itemId, q) =>
    setCarts((c) => ({ ...c, [vendorId]: { ...(c[vendorId] || {}), [itemId]: Math.max(0, q) } }));

  // The robot's progress decides which screen to show once an order exists.
  useEffect(() => {
    if (!order) return;
    if (order.stage === "arrived" || order.stage === "delivered") setScreen("arrived");
  }, [order?.stage]); // eslint-disable-line react-hooks/exhaustive-deps

  const dropPoint = DROP_POINTS.find((p) => p.id === dropId);

  const goHome = () => {
    if (order?.stage === "delivered") {
      send({ type: "reset" });
      setCarts({});
    }
    setError(null);
    setScreen("home");
  };

  let view;
  if (screen === "menu") {
    view = <Menu vendor={vendor} cart={cart} setQty={setQty} onBack={() => setScreen("home")} onCheckout={() => setScreen("checkout")} />;
  } else if (screen === "checkout") {
    view = (
      <Checkout
        vendor={vendor} cart={cart} dropId={dropId} setDropId={setDropId} phone={phone} setPhone={setPhone}
        connected={connected}
        onBack={() => setScreen("menu")}
        onPlace={(o) => { send({ type: "place_order", order: o }); setScreen("tracking"); }}
      />
    );
  } else if (screen === "tracking" && order) {
    view = <Tracking order={order} robotOnline={robotOnline} send={send} vel={vel} onHome={() => setScreen("home")} />;
  } else if (screen === "arrived" && order) {
    view = <Arrived order={order} send={send} error={error} onDone={goHome} />;
  } else if (screen === "tracking" || screen === "arrived") {
    view = <div className="shell pad"><p className="muted">Sending your order…</p></div>;
  } else {
    view = (
      <Home
        connected={connected} robotOnline={robotOnline} dropPoint={dropPoint}
        hasOrder={!!order && order.stage !== "delivered"}
        onVendor={(id) => { setVendorId(id); setScreen("menu"); }}
        onTrack={() => setScreen(order?.stage === "arrived" ? "arrived" : "tracking")}
      />
    );
  }

  return (
    <main>
      {view}
      {!connected && <div className="toast" role="status">Can't reach the CampusBot server. Is it running on the laptop?</div>}
    </main>
  );
}
