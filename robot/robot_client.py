#!/usr/bin/env python3
"""
CampusBot robot client. Runs on the robot's Raspberry Pi.

It connects to the CampusBot server, receives the same velocity commands
ROS 2 teleop_twist_keyboard would publish on /cmd_vel (geometry_msgs/Twist),
turns them into left and right wheel speeds for a two-wheel (differential
drive) robot, and sends those to the Arduino Nano over USB serial.

Serial commands sent to the Nano:
    M<left>,<right>\\n   wheel power from -255 to 255, e.g. M180,-180
    S   stop          K   lock lid      U   unlock lid      O   new order

Run it:
    python3 robot_client.py --server "ws://192.168.1.20:3000/ws?role=robot"

Tune it to your robot:
    --wheel-sep    distance between the two wheels in metres (default 0.20)
    --max-speed    wheel speed in m/s when the motor gets full power (default 0.60)
    --min-power    smallest power that actually turns your motors (default 70)

No Arduino plugged in yet? Add --no-serial to only print the commands.
"""

import argparse
import asyncio
import glob
import json
import time

import websockets


class Arduino:
    def __init__(self, port, baud, enabled):
        self.ser = None
        if not enabled:
            print("[serial] off, commands are only printed")
            return
        import serial  # pyserial

        if port == "auto":
            found = sorted(glob.glob("/dev/ttyUSB*") + glob.glob("/dev/ttyACM*"))
            if not found:
                raise SystemExit("No Arduino found on /dev/ttyUSB* or /dev/ttyACM*. Plug it in, or pass --port.")
            port = found[0]
        self.ser = serial.Serial(port, baud, timeout=0.1)
        time.sleep(2)  # the Nano resets when the port opens
        print(f"[serial] connected to Arduino on {port}")

    def write(self, text):
        print(f"[serial] -> {text.strip()}")
        if self.ser:
            self.ser.write(text.encode())


def twist_to_wheels(linear_x, angular_z, wheel_sep, max_speed, min_power=0):
    """Differential drive: the standard /cmd_vel -> left/right wheel maths.

    left  = v - w * L / 2
    right = v + w * L / 2
    then scaled so max_speed m/s = full power (255).
    """
    left = linear_x - angular_z * wheel_sep / 2
    right = linear_x + angular_z * wheel_sep / 2

    def to_pwm(v):
        pwm = max(-255, min(255, round(v / max_speed * 255)))
        # Small DC motors don't move below some power. Lift any non-zero
        # value up to min_power so slow turns still happen.
        if pwm != 0 and abs(pwm) < min_power:
            pwm = min_power if pwm > 0 else -min_power
        return pwm

    return to_pwm(left), to_pwm(right)


async def run(server, arduino, wheel_sep, max_speed, min_power):
    async for ws in websockets.connect(server, ping_interval=10):
        try:
            print(f"[ws] connected to {server}")
            await ws.send(json.dumps({"type": "log", "text": "robot online"}))
            async for raw in ws:
                msg = json.loads(raw)
                kind = msg.get("type")
                if kind == "start":
                    print(f"[order] {msg.get('orderId')}: {msg.get('vendor')} -> {msg.get('dropPoint')}")
                    arduino.write("O")
                elif kind == "cmd_vel":
                    vx = msg["linear"]["x"]
                    wz = msg["angular"]["z"]
                    if vx == 0 and wz == 0:
                        arduino.write("S")
                    else:
                        left, right = twist_to_wheels(vx, wz, wheel_sep, max_speed, min_power)
                        print(f"[cmd_vel] key {msg.get('key')!r}: linear.x={vx} angular.z={wz}")
                        arduino.write(f"M{left},{right}\n")
                elif kind == "lock":
                    arduino.write("K")
                elif kind == "unlock":
                    arduino.write("U")
        except websockets.ConnectionClosed:
            arduino.write("S")
            print("[ws] lost the server, retrying...")
            continue


def main():
    p = argparse.ArgumentParser(description="CampusBot robot client")
    p.add_argument("--server", required=True, help='e.g. "ws://192.168.1.20:3000/ws?role=robot"')
    p.add_argument("--port", default="auto", help="Arduino serial port, e.g. /dev/ttyUSB0 (default: auto)")
    p.add_argument("--baud", type=int, default=115200)
    p.add_argument("--wheel-sep", type=float, default=0.20, help="metres between the wheels")
    p.add_argument("--max-speed", type=float, default=0.60, help="wheel m/s at full motor power")
    p.add_argument("--min-power", type=int, default=70, help="lowest motor power that still moves the robot (0-255)")
    p.add_argument("--no-serial", action="store_true", help="print commands instead of sending them")
    args = p.parse_args()

    arduino = Arduino(args.port, args.baud, not args.no_serial)
    try:
        asyncio.run(run(args.server, arduino, args.wheel_sep, args.max_speed, args.min_power))
    except KeyboardInterrupt:
        arduino.write("S")
        print("\nstopped")


if __name__ == "__main__":
    main()
