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

### Driving uses the ROS 2 teleop keys

The app's control pad is a copy of ROS 2 [`teleop_twist_keyboard`](https://github.com/ros2/teleop_twist_keyboard): same keys, same starting speeds, same maths. So the robot moves exactly as it would if you drove it from a ROS 2 terminal.

```
   u    i    o          u  forward + turn left    i  forward    o  forward + turn right
   j    k    l          j  turn left on the spot  k  stop       l  turn right on the spot
   m    ,    .          m  back + turn            ,  back       .  back + turn the other way
```

| Key | Speed change (same as teleop) |
|---|---|
| `q` / `z` | all speeds up / down 10% |
| `w` / `x` | forward speed only, up / down 10% |
| `e` / `c` | turning speed only, up / down 10% |

Starting speeds: **0.5 m/s** forward, **1.0 rad/s** turning. On a laptop the real keys work; on a phone, tap the pad. Holding a key resends it every 200 ms; letting go sends `k`.

### Laptop → Pi (JSON over WebSocket)

| Message | When it is sent |
|---|---|
| `{"type":"start","orderId":"0141","vendor":"Iya Moria","dropPoint":"Jaja Hall"}` | Someone placed an order |
| `{"type":"lock"}` | The item is loaded, lock the lid |
| `{"type":"cmd_vel", "key":"i", "linear":{"x":0.5,"y":0,"z":0}, "angular":{"x":0,"y":0,"z":0}, "speed":0.5, "turn":1.0}` | A teleop key was pressed. `linear` and `angular` are exactly the `geometry_msgs/Twist` that teleop would publish on `/cmd_vel` |
| `{"type":"unlock"}` | The buyer entered the right code |

### Pi → Nano (USB serial, 115200 baud)

The Pi turns each Twist into left and right wheel power with the standard two-wheel formula:

```
left  = linear.x − angular.z × wheel_sep / 2
right = linear.x + angular.z × wheel_sep / 2
```

then scales it so `--max-speed` m/s is full power (255).

| Command | Action |
|---|---|
| `M<left>,<right>` + newline | Wheel power, −255 to 255. `M212,212` is straight ahead, `M-70,70` spins left |
| `S` | Stop |
| `K` / `U` | Lock / unlock the lid |
| `O` | New order (blinks the onboard LED 3 times) |
| `F` `B` `L` `R` | Fixed-power forward, back, left, right. Only for bench tests from the Serial Monitor |

**Tune it to your robot** with three settings on `robot_client.py`:

| Setting | Default | What to set |
|---|---|---|
| `--wheel-sep` | `0.20` | Distance between the two wheels, in metres. Measure centre to centre |
| `--max-speed` | `0.60` | How fast a wheel goes at full power, in m/s. Drive at full power for 2 s and measure the distance |
| `--min-power` | `70` | The lowest power that still turns your motors. Raise it if the robot hums but won't turn on the spot |

**Safety:** the Nano stops the motors by itself if no drive command arrives for 500 ms. So if Wi-Fi drops or the app closes mid-drive, the robot stops. Do not remove this.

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
4. Try `B`, `L`, `R`, and `M150,-150` (spin right). Then `U` and `K` for the lid.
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
- Hold the `i` key on the tracking screen. The Pi prints `[cmd_vel] key 'i': linear.x=0.5 angular.z=0` and `-> M212,212` repeatedly, then `-> S` when you let go.

**Step 4: Everything together**

Plug the Nano into the Pi and run the same command **without** `--no-serial`:

```bash
python3 robot_client.py --server "ws://192.168.1.20:3000/ws?role=robot"
```

The Pi finds the Nano by itself. If it picks the wrong port, add `--port /dev/ttyUSB0` (clones) or `--port /dev/ttyACM0` (originals).

Wheels still off the table: place an order, hold the keys, tap **The robot reached me**, then **Unlock the lid**. Then put it on the floor, drive it for real, and tune `--wheel-sep`, `--max-speed` and `--min-power` (section 4) until `i` drives straight and `j` / `l` turn cleanly.

## 7. Using ROS 2 instead

If the robot is driven by a ROS 2 node, use `robot/ros2_bridge.py` **instead of** `robot_client.py` (run one or the other, not both). It publishes the app's commands on the same topic and in the same message type as `teleop_twist_keyboard`, so a node that already works with teleop works with the app unchanged.

| Topic | Type | What |
|---|---|---|
| `cmd_vel` | `geometry_msgs/TwistStamped` | The exact message `teleop_twist_keyboard --ros-args -p stamped:=true` would publish for the key pressed in the app |
| `teleop_key` | `std_msgs/String` | The raw key, e.g. `"i"`, if your node wants keys instead |
| `lid_cmd` | `std_msgs/Bool` | `true` = unlock the lid, `false` = lock |
| `campusbot/order` | `std_msgs/String` | JSON of a new order (vendor, meeting point) |

**Run it on the Pi** (with ROS 2 sourced, and the CampusBot server running):

```bash
source /opt/ros/jazzy/setup.bash
pip install websockets          # once
python3 robot/ros2_bridge.py
```

By default it connects to a server on the same Pi at port 3000. Change it, or the topic, the same way as any ROS 2 node:

```bash
# server on another port or machine
python3 robot/ros2_bridge.py --ros-args -p server:="ws://localhost:4000/ws?role=robot"

# your node listens on a different topic
python3 robot/ros2_bridge.py --ros-args -r cmd_vel:=/my_robot/cmd_vel

# your node wants a plain Twist instead of TwistStamped
python3 robot/ros2_bridge.py --ros-args -p stamped:=false
```

**Match the message type to your controller.** ROS 2 Jazzy's `diff_drive_controller` expects `TwistStamped`, so the bridge sends that by default, the same as `teleop_twist_keyboard --ros-args -p stamped:=true`. If you drive your robot with plain teleop (no `stamped:=true`), run the bridge with `-p stamped:=false`. A wrong type fails silently: the controller just ignores the messages. `ros2 topic info /cmd_vel` shows which type each side uses.

**Check it matches teleop:** in one terminal run `ros2 topic echo /cmd_vel`. Press `i` in the app, then press `i` in `ros2 run teleop_twist_keyboard teleop_twist_keyboard --ros-args -p stamped:=true`. The two messages should be identical.

**Safety:** if no command arrives for 0.6 s while the robot is moving (Wi-Fi drop, app closed), the bridge publishes a stop. Change it with `-p timeout:=1.0`.

This node was tested against the CampusBot server with a stand-in for `rclpy`, not yet on a real ROS 2 install. If anything fails on the Pi, the first thing to check is that ROS 2 is sourced in that terminal.

## 8. Troubleshooting

| Problem | Fix |
|---|---|
| Phone can't open the app | Phone and laptop on different Wi-Fi, or the laptop firewall is blocking port 3000. Allow Node.js through the firewall. |
| Pi says connection refused | Wrong IP. Use the exact **Robot connects** line the server printed. The laptop's IP changes when you switch networks. |
| `No Arduino found` | USB cable is charge-only, or the Nano isn't plugged in. Try another cable. Run `ls /dev/tty*` to see the port. |
| `Permission denied: /dev/ttyUSB0` | Run `sudo usermod -aG dialout $USER`, then log out and back in. |
| Port busy | The Arduino IDE Serial Monitor is still open somewhere. Close it. |
| Wheels twitch and stop | Normal if you tap a key. Hold it to keep driving. |
| Robot won't turn on the spot (`j`, `l`) | Raise `--min-power`, e.g. to 100. |
| `i` curves to one side | One motor is weaker. Lower `--max-speed` a little, or check the wheel and wiring on the strong side. |
| Turns feel too fast or too slow | Measure and set `--wheel-sep`, or use `e` / `c` in the app. |
| Motors don't move at all | Missing common ground, ENA/ENB jumpers still on, or battery too flat. |
| Nano keeps resetting | Servo or motors powered through the Nano. Give them their own supply with a shared ground. |
| Robot drives in circles | One motor is wired backwards. Swap its two wires on the L298N. |

## Who to ask

Questions about the app or server: Blessing Esabu, Tech-sis123 on GitHub.
