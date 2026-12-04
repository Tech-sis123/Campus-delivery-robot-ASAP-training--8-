// One process runs everything: the Next.js web app and the WebSocket
// server the robot and the phones talk to (on the same port, at /ws).
//
//   Phones / laptop browser  ->  ws://<laptop-ip>:3000/ws?role=app
//   Robot (Raspberry Pi)     ->  ws://<laptop-ip>:3000/ws?role=robot

const { createServer } = require("http");
const { parse } = require("url");
const os = require("os");
const next = require("next");
const { WebSocketServer } = require("ws");

const prod = process.argv.includes("--prod");
const port = parseInt(process.env.PORT || "3000", 10);
const app = next({ dev: !prod });
const handle = app.getRequestHandler();

// ---- Demo state (kept in memory, resets when the server restarts) ----
const state = {
  order: null, // the current order, or null
};
let robot = null; // the robot's socket, if connected
const apps = new Set(); // every open browser tab
let orderCount = 140;
const timers = [];

function send(ws, msg) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
}

function publicState() {
  return { type: "state", robotOnline: !!robot, order: state.order };
}

function broadcast() {
  const msg = publicState();
  for (const ws of apps) send(ws, msg);
}

function toRobot(msg) {
  if (robot) send(robot, msg);
  else console.log("[robot offline] would send:", msg);
}

function setStage(stage) {
  if (!state.order) return;
  state.order.stage = stage;
  state.order.updatedAt = Date.now();
  console.log(`[order ${state.order.id}] ${stage}`);
  broadcast();
}

function clearTimers() {
  while (timers.length) clearTimeout(timers.pop());
}

function later(ms, fn) {
  timers.push(setTimeout(fn, ms));
}

// What happens when someone places an order.
// The robot gets "start" straight away. The pickup and "on the way" steps
// move on by themselves so the demo flows without anyone at the vendor.
function placeOrder(input) {
  clearTimers();
  orderCount += 1;
  const code = String(Math.floor(1000 + Math.random() * 9000));
  state.order = {
    id: String(orderCount).padStart(4, "0"),
    code,
    vendor: input.vendor,
    items: input.items,
    total: input.total,
    dropPoint: input.dropPoint,
    phone: input.phone,
    stage: "placed",
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  console.log(`[order ${state.order.id}] placed, unlock code ${code}`);
  broadcast();

  later(1200, () => {
    setStage("robot_started");
    toRobot({
      type: "start",
      orderId: state.order.id,
      vendor: state.order.vendor,
      dropPoint: state.order.dropPoint,
    });
  });
  later(5200, () => {
    setStage("picked_up");
    toRobot({ type: "lock" });
  });
  later(8200, () => setStage("on_the_way"));
}

function handleAppMessage(ws, msg) {
  switch (msg.type) {
    case "place_order":
      placeOrder(msg.order || {});
      break;
    case "drive": {
      const dir = msg.dir;
      if (["forward", "back", "left", "right", "stop"].includes(dir)) {
        toRobot({ type: "drive", dir });
      }
      break;
    }
    case "arrived":
      clearTimers();
      setStage("arrived");
      toRobot({ type: "drive", dir: "stop" });
      break;
    case "unlock":
      if (!state.order) return;
      if (String(msg.code) === state.order.code) {
        toRobot({ type: "unlock" });
        setStage("delivered");
      } else {
        send(ws, { type: "error", message: "That code is not right. Check the code and try again." });
      }
      break;
    case "reset":
      clearTimers();
      state.order = null;
      toRobot({ type: "drive", dir: "stop" });
      broadcast();
      break;
    default:
      break;
  }
}

function handleRobotMessage(msg) {
  // The robot can report its own progress, e.g. {"type":"status","stage":"arrived"}
  if (msg.type === "status" && state.order) {
    const allowed = ["robot_started", "picked_up", "on_the_way", "arrived", "delivered"];
    if (allowed.includes(msg.stage)) {
      if (msg.stage === "arrived") clearTimers();
      setStage(msg.stage);
    }
  }
  if (msg.type === "log") console.log("[robot]", msg.text);
}

function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === "IPv4" && !a.internal) out.push(a.address);
    }
  }
  return out;
}

app.prepare().then(() => {
  const server = createServer((req, res) => handle(req, res, parse(req.url, true)));
  const wss = new WebSocketServer({ noServer: true });
  const nextUpgrade = app.getUpgradeHandler();

  server.on("upgrade", (req, socket, head) => {
    const { pathname } = parse(req.url, true);
    if (pathname === "/ws") {
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
    } else {
      nextUpgrade(req, socket, head); // Next.js hot reload in dev
    }
  });

  wss.on("connection", (ws, req) => {
    const { query } = parse(req.url, true);
    const role = query.role === "robot" ? "robot" : "app";

    if (role === "robot") {
      if (robot) robot.close();
      robot = ws;
      console.log("Robot connected");
      broadcast();
    } else {
      apps.add(ws);
      send(ws, publicState());
    }

    ws.on("message", (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (role === "robot") handleRobotMessage(msg);
      else handleAppMessage(ws, msg);
    });

    ws.on("close", () => {
      if (role === "robot" && robot === ws) {
        robot = null;
        console.log("Robot disconnected");
        broadcast();
      } else {
        apps.delete(ws);
      }
    });
  });

  server.listen(port, "0.0.0.0", () => {
    console.log(`\nCampusBot is running (${prod ? "production" : "development"})`);
    console.log(`  On this laptop:  http://localhost:${port}`);
    const publicUrl = process.env.RENDER_EXTERNAL_URL; // set by Render
    if (publicUrl) {
      console.log(`  App:             ${publicUrl}`);
      console.log(`  Robot connects:  ${publicUrl.replace(/^http/, "ws")}/ws?role=robot`);
    }
    for (const ip of lanAddresses()) {
      console.log(`  On a phone:      http://${ip}:${port}`);
      console.log(`  Robot connects:  ws://${ip}:${port}/ws?role=robot`);
    }
    console.log("");
  });
});
