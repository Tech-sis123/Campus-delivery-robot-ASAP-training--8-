#!/usr/bin/env python3
"""
CampusBot robot client. Runs on the robot's Raspberry Pi.

It connects to the CampusBot server on the laptop over Wi-Fi, listens for
orders and arrow-key commands from the app, and passes them to the Arduino
Nano over USB serial as single letters:

    F forward   B back   L left   R right   S stop
    K lock lid  U unlock lid   O order started (beep/LED)

Run it:
    python3 robot_client.py --server ws://192.168.1.20:3000/ws?role=robot

No Arduino plugged in yet? Add --no-serial to just print the commands.
"""

import argparse
import asyncio
import glob
import json
import time

import websockets

DRIVE = {"forward": "F", "back": "B", "left": "L", "right": "R", "stop": "S"}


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

    def write(self, letter):
        print(f"[serial] -> {letter}")
        if self.ser:
            self.ser.write(letter.encode())


async def run(server, arduino):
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
                elif kind == "drive":
                    letter = DRIVE.get(msg.get("dir"))
                    if letter:
                        arduino.write(letter)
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
    p.add_argument("--server", required=True, help="e.g. ws://192.168.1.20:3000/ws?role=robot")
    p.add_argument("--port", default="auto", help="Arduino serial port, e.g. /dev/ttyUSB0 (default: auto)")
    p.add_argument("--baud", type=int, default=115200)
    p.add_argument("--no-serial", action="store_true", help="print commands instead of sending them")
    args = p.parse_args()

    arduino = Arduino(args.port, args.baud, not args.no_serial)
    try:
        asyncio.run(run(args.server, arduino))
    except KeyboardInterrupt:
        arduino.write("S")
        print("\nstopped")


if __name__ == "__main__":
    main()
