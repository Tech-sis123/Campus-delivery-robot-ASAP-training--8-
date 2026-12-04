# CampusBot: campus delivery robot

A demo of a campus delivery robot for the University of Lagos. Someone orders from a vendor like Iya Moria on their phone, the order goes straight to the robot, and the robot's lid only opens with the buyer's code.

Everything runs from this one repo:

| Part | Where | What it does |
|---|---|---|
| Web app | `app/` | The phone app: pick a vendor, order, track the robot, unlock the lid |
| Server | `server.js` | Serves the app and a WebSocket at `/ws` that links the phones to the robot |
| Robot client | `robot/robot_client.py` | Runs on the Raspberry Pi and passes commands to the Arduino |
| ROS 2 bridge | `robot/ros2_bridge.py` | Use instead of the robot client when a ROS 2 node drives the robot: publishes `cmd_vel` like teleop |
| Firmware | `robot/arduino/campusbot/campusbot.ino` | Runs on the Arduino Nano and drives the L298N motors and the lid lock |

```
Phone (browser) ──Wi-Fi──▶ Laptop: server.js :3000 ◀──Wi-Fi── Raspberry Pi ──USB──▶ Arduino Nano ──▶ L298N + motors, lid
```

See [INTEGRATION.md](INTEGRATION.md) for wiring and step-by-step robot bring-up.

No internet is needed at the demo. The laptop, the phone and the robot just have to be on the **same Wi-Fi or hotspot**.

---

## 1. Set up the laptop (once)

You need [Node.js 20 or newer](https://nodejs.org).

```bash
git clone https://github.com/Tech-sis123/Campus-delivery-robot-ASAP-training--8-.git
cd Campus-delivery-robot-ASAP-training--8-
npm install
npm run build
```

## 2. Start the server (every demo)

```bash
npm start
```

It prints the addresses to use, for example:

```
CampusBot is running (production)
  On this laptop:  http://localhost:3000
  On a phone:      http://192.168.1.20:3000
  Robot connects:  ws://192.168.1.20:3000/ws?role=robot
```

Open the **On a phone** address on any phone on the same Wi-Fi. That is the app.

Changing the code while you work? Use `npm run dev` instead, which reloads on save.

> If the phone can't open the page, the laptop's firewall is probably blocking port 3000. Allow Node.js through the firewall, or turn the hotspot's client isolation off.

## Option: put it online with Render

Prefer a public link over running it on a laptop? The repo deploys to [Render](https://render.com) as it is, WebSockets included.

1. Sign in to Render with GitHub.
2. Click **New → Blueprint**, pick this repo, and click **Apply**. Render reads `render.yaml` and builds it.
3. When it's live you get a link like `https://campusbot-xxxx.onrender.com`. Open it on any phone, on any network.
4. The robot connects to the same address with `wss` instead of `https`:

```bash
python3 robot_client.py --server "wss://campusbot-xxxx.onrender.com/ws?role=robot"
```

Things to know about Render's free plan:
- It **goes to sleep after 15 minutes** with no traffic and takes **about a minute to wake up**. Open the link a few minutes before you present.
- The Pi and the phones now need **internet** (mobile data or Wi-Fi), not a shared network.
- Orders are kept in memory, so they reset whenever the service restarts or sleeps. That's fine for a demo.

The laptop setup above still works too, and it's the safer choice if the venue's internet is weak.

## 3. Set up the robot

### Arduino Nano (once)

1. Open `robot/arduino/campusbot/campusbot.ino` in the Arduino IDE.
2. Check the pin numbers at the top match your wiring (L298N on pins 5–10, lid servo on pin 3).
3. Board: **Arduino Nano**. Upload.
4. Close the Arduino IDE serial monitor afterwards, or the Pi can't use the port.

### Raspberry Pi (once)

Copy the `robot` folder to the Pi, then:

```bash
cd robot
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
sudo usermod -aG dialout $USER   # lets you use the USB port, then log out and back in
```

### Raspberry Pi (every demo)

Plug the Nano into the Pi's USB port, then use the **Robot connects** address the server printed:

```bash
cd robot
source .venv/bin/activate
python3 robot_client.py --server "ws://192.168.1.20:3000/ws?role=robot"
```

The app's status bar turns green: **Robot 01 is free at Iya Moria**.

No Arduino handy? Add `--no-serial` and the Pi just prints the commands it would send.

**Driving with ROS 2?** Run `python3 robot/ros2_bridge.py` instead of `robot_client.py`. It publishes the app's controls on `cmd_vel` exactly like `teleop_twist_keyboard`. Details in [INTEGRATION.md](INTEGRATION.md), section 7.

---

## Running the demo

1. Open the app on a phone. Tap **Iya Moria**, add jollof rice and dodo, tap **Checkout**.
2. Pick where to meet (for example Faculty of Engineering), type a phone number, tap **Place order and send robot**. The robot gets the order straight away; the Nano's LED blinks.
3. The tracking screen moves through *Robot started → Picked up, lid locked → On the way* by itself.
4. **Hold** a key on the control pad to drive the robot to the person. The pad uses the ROS 2 `teleop_twist_keyboard` keys (`u i o / j k l / m , .`, with `q z w x e c` for speed), and on a laptop you can press the real keys. Let go and it stops.
5. Tap **The robot reached me**. The yellow screen shows the 4-digit code.
6. Tap **Unlock the lid**. The lid opens. Tap **New order** to reset for the next run.

If the robot isn't connected, the app still runs the whole flow in demo mode, so the pitch never stalls.

### How driving works

The control pad sends the same `/cmd_vel` Twist that ROS 2 `teleop_twist_keyboard` would, starting at 0.5 m/s and 1.0 rad/s. The Pi converts it to left and right wheel power for the Nano. Key map, message formats and tuning are in [INTEGRATION.md](INTEGRATION.md).

For safety the Nano stops the motors if no drive command comes in for half a second, so a dropped connection never leaves the robot running.

---

## Changing the demo

- **Vendors, menus, prices, meeting points:** `lib/data.js`. The prices there are sample figures for the demo.
- **How long each tracking step takes:** the `later(...)` timings in `placeOrder()` in `server.js`.
- **Port:** `PORT=4000 npm start`.

## Project layout

```
app/                 Next.js app (page.js has every screen)
lib/data.js          Vendors, menus, meeting points
server.js            Web server + WebSocket at /ws
robot/robot_client.py
robot/requirements.txt
robot/arduino/campusbot/campusbot.ino
```

Built for the ASAP training programme at Nithub, University of Lagos.
