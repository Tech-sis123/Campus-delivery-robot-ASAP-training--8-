# Integrating CampusBot with the robot

This guide is for the team wiring the robot to the web app. Read it top to bottom once, then use the checklist in section 6 on the day.

## 1. How the pieces talk

```
Phone (web app)
     │  Wi-Fi
     ▼
Laptop: server.js  (port 3000, WebSocket at /ws)
     ▲  Wi-Fi
     │
Raspberry Pi 3 A+: robot/robot_client.py
     │  USB cable
     ▼
Arduino Nano: robot/arduino/campusbot/campusbot.ino
     │
     ├── L298N ── left and right motors
     └── lid lock (servo)
```

- The **laptop** runs the server. Everything else connects to it.
- The **Pi** only passes messages along. It does no driving logic.
- The **Nano** turns one-letter commands into motor and lid movements.
- The laptop, phone and Pi must be on the **same Wi-Fi or hotspot**. No internet is needed.
- **Hosted on Render instead?** Then the "laptop" is the Render link. The Pi connects to `wss://<your-app>.onrender.com/ws?role=robot` and needs internet. Everything else in this guide is the same. See the README's Render section.

## 2. What you need

- Laptop with Node.js 20+, with this repo cloned and built (`npm install`, `npm run build`)
- Raspberry Pi 3 A+ with Raspberry Pi OS and Python 3, on the same Wi-Fi as the laptop
- Arduino Nano with a USB cable to the Pi
- L298N motor driver, two DC motors, battery pack
- A small servo for the lid lock (optional: everything else works without it)

## 3. Wiring the Nano

These are the pins the firmware expects. If you wire differently, change the numbers at the top of `campusbot.ino` to match.

| Nano pin | Goes to | Job |
|---|---|---|
| D5 | L298N ENA | Left motor speed |
| D7 | L298N IN1 | Left motor direction |
| D8 | L298N IN2 | Left motor direction |
| D6 | L298N ENB | Right motor speed |
| D9 | L298N IN3 | Right motor direction |
| D10 | L298N IN4 | Right motor direction |
| D3 | Servo signal | Lid lock |
| GND | L298N GND and servo GND | Common ground |

Power notes:
- **Remove the ENA and ENB jumpers** on the L298N, or the speed pins do nothing.
- **All grounds must be joined**: battery, L298N, Nano and servo. Most "motors do nothing" problems are a missing common ground.
- Power the servo from the 5 V regulator or buck converter, not the Nano's 5 V pin. A servo pulling current through the Nano can reset it.
- The Nano gets its power and data from the Pi's USB port.

## 4. The commands

### Laptop → Pi (JSON over WebSocket)

| Message | When it is sent |
|---|---|
| `{"type":"start","orderId":"0141","vendor":"Iya Moria","dropPoint":"Jaja Hall"}` | Someone placed an order |
| `{"type":"lock"}` | The item is loaded, lock the lid |
| `{"type":"drive","dir":"forward"}` | Arrow held. `dir` is `forward`, `back`, `left`, `right` or `stop` |
| `{"type":"unlock"}` | The buyer entered the right code |

While an arrow is held, the app sends the same `drive` message **every 200 ms**. When it is released, it sends `stop`.

### Pi → Nano (USB serial, 115200 baud)

| Letter | Action |
|---|---|
| `F` | Forward |
| `B` | Back |
| `L` | Turn left (spins in place) |
| `R` | Turn right (spins in place) |
| `S` | Stop |
| `K` | Lock lid |
| `U` | Unlock lid |
| `O` | New order (blinks the onboard LED 3 times) |

**Safety:** the Nano stops the motors by itself if no drive letter arrives for 500 ms. So if Wi-Fi drops or the app closes mid-drive, the robot stops. Do not remove this.

### Pi → Laptop (optional)

The Pi can report progress. If you add sensors later, send these and the app updates by itself:

```json
{"type":"status","stage":"arrived"}
{"type":"log","text":"battery low"}
```

Stages the app understands: `robot_started`, `picked_up`, `on_the_way`, `arrived`, `delivered`. Logs show in the laptop terminal.

## 5. First-time setup

### On the Nano

1. Open `robot/arduino/campusbot/campusbot.ino` in the Arduino IDE.
2. Tools → Board → **Arduino Nano**. If the upload fails, try Tools → Processor → **ATmega328P (Old Bootloader)**. Most cheap Nano clones need this.
3. Upload.

### On the Pi

Copy the `robot` folder to the Pi (USB stick, `scp`, or `git clone` the repo), then:

```bash
cd robot
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
sudo usermod -aG dialout $USER
```

Log out and back in after the last line, so the Pi is allowed to use the USB port.

## 6. Bring-up checklist

Test one link at a time. Don't move on until each step works.

**Step 1: Nano and motors alone**
1. Plug the Nano into a laptop and open the Arduino IDE Serial Monitor at **115200 baud**, with line ending set to **No line ending**.
2. Lift the robot so the wheels are off the table.
3. Type `F` and press Enter. Both wheels spin forward for half a second, then stop (that's the safety timeout working).
4. Try `B`, `L`, `R`. Then `U` and `K` for the lid.
5. A wheel spins the wrong way? Swap that motor's two wires on the L298N.
6. **Close the Serial Monitor** when done, or the Pi can't open the port later.

**Step 2: Laptop server**
1. On the laptop: `npm start`.
2. Note the **Robot connects** address it prints, e.g. `ws://192.168.1.20:3000/ws?role=robot`.
3. Open the **On a phone** address on a phone. The app loads.

**Step 3: Pi talks to the laptop (no motors yet)**

```bash
cd robot && source .venv/bin/activate
python3 robot_client.py --server "ws://192.168.1.20:3000/ws?role=robot" --no-serial
```

- The Pi prints `[ws] connected`, the laptop prints `Robot connected`, and the app's status bar turns green.
- Place an order on the phone. The Pi prints `[order] ...` and `-> O`.
- Hold an arrow on the tracking screen. The Pi prints `-> F` repeatedly, then `-> S` on release.

**Step 4: Everything together**

Plug the Nano into the Pi and run the same command **without** `--no-serial`:

```bash
python3 robot_client.py --server "ws://192.168.1.20:3000/ws?role=robot"
```

The Pi finds the Nano by itself. If it picks the wrong port, add `--port /dev/ttyUSB0` (clones) or `--port /dev/ttyACM0` (originals).

Wheels still off the table: place an order, hold the arrows, tap **The robot reached me**, then **Unlock the lid**. Then put it on the floor and drive it for real.

## 7. Using ROS 2 instead

If your Pi already runs ROS 2 (as in the ASAP sessions), you can skip the Nano letter protocol and turn the app's commands into `/cmd_vel`. Keep the laptop server as it is and replace `robot_client.py` with a node like the one below.

> This example is a starting point and has **not been tested on the robot**. Check speeds and topic names against your setup.

```python
# ros2_bridge.py: app commands -> /cmd_vel and /lid_cmd
import asyncio, json, threading
import rclpy
from rclpy.node import Node
from geometry_msgs.msg import Twist
from std_msgs.msg import Bool
import websockets

SERVER = "ws://192.168.1.20:3000/ws?role=robot"
SPEED, TURN = 0.2, 1.0  # m/s, rad/s
MOVES = {"forward": (SPEED, 0), "back": (-SPEED, 0), "left": (0, TURN), "right": (0, -TURN), "stop": (0, 0)}

class Bridge(Node):
    def __init__(self):
        super().__init__("campusbot_bridge")
        self.cmd = self.create_publisher(Twist, "/cmd_vel", 10)
        self.lid = self.create_publisher(Bool, "/lid_cmd", 10)  # True = open

    def drive(self, dir):
        lin, ang = MOVES[dir]
        t = Twist(); t.linear.x = float(lin); t.angular.z = float(ang)
        self.cmd.publish(t)

async def run(node):
    async for ws in websockets.connect(SERVER):
        try:
            async for raw in ws:
                msg = json.loads(raw)
                if msg["type"] == "drive" and msg.get("dir") in MOVES:
                    node.drive(msg["dir"])
                elif msg["type"] in ("lock", "unlock"):
                    node.lid.publish(Bool(data=msg["type"] == "unlock"))
        except websockets.ConnectionClosed:
            node.drive("stop")

def main():
    rclpy.init()
    node = Bridge()
    threading.Thread(target=rclpy.spin, args=(node,), daemon=True).start()
    asyncio.run(run(node))

if __name__ == "__main__":
    main()
```

Keep a stop-on-silence timeout in whatever node reads `/cmd_vel`, the same way the Nano does.

## 8. Troubleshooting

| Problem | Fix |
|---|---|
| Phone can't open the app | Phone and laptop on different Wi-Fi, or the laptop firewall is blocking port 3000. Allow Node.js through the firewall. |
| Pi says connection refused | Wrong IP. Use the exact **Robot connects** line the server printed. The laptop's IP changes when you switch networks. |
| `No Arduino found` | USB cable is charge-only, or the Nano isn't plugged in. Try another cable. Run `ls /dev/tty*` to see the port. |
| `Permission denied: /dev/ttyUSB0` | Run `sudo usermod -aG dialout $USER`, then log out and back in. |
| Port busy | The Arduino IDE Serial Monitor is still open somewhere. Close it. |
| Wheels twitch and stop | Normal if you tap an arrow. Hold it to keep driving. |
| Motors don't move at all | Missing common ground, ENA/ENB jumpers still on, or battery too flat. |
| Nano keeps resetting | Servo or motors powered through the Nano. Give them their own supply with a shared ground. |
| Robot drives in circles | One motor is wired backwards. Swap its two wires on the L298N. |

## Who to ask

Questions about the app or server: Blessing Esabu, Tech-sis123 on GitHub.
