#!/usr/bin/env python3
"""
CampusBot ROS 2 bridge. Runs on the robot's Raspberry Pi instead of
robot_client.py when the robot is driven by ROS 2.

The app's control pad uses the teleop_twist_keyboard keys (u i o / j k l /
m , . and q z w x e c). The CampusBot server turns each key into the exact
geometry_msgs/Twist that teleop_twist_keyboard would publish. This node
connects to the server and publishes it on cmd_vel, so any node that works
with teleop_twist_keyboard works with the app with no changes.

Publishes:
  cmd_vel            geometry_msgs/TwistStamped (or Twist with stamped:=false)
  teleop_key         std_msgs/String   the raw key pressed, e.g. "i"
  lid_cmd            std_msgs/Bool     True = unlock the lid, False = lock
  campusbot/order    std_msgs/String   JSON of a new order

Run (server on the same Pi, default port 3000):
  python3 ros2_bridge.py

Different server or port:
  python3 ros2_bridge.py --ros-args -p server:="ws://localhost:4000/ws?role=robot"

Your node listens on another topic? Remap it, as with teleop:
  python3 ros2_bridge.py --ros-args -r cmd_vel:=/my_robot/cmd_vel

Parameters (same names as teleop_twist_keyboard where they overlap):
  server      WebSocket address of the CampusBot server
  stamped     publish TwistStamped (default true, what ROS 2 Jazzy's
              diff_drive_controller expects). Use false for plain Twist.
  frame_id    frame_id for TwistStamped (default "")
  timeout     seconds without a command before sending a stop (default 0.6)
"""

import asyncio
import json
import threading
import time

import rclpy
from geometry_msgs.msg import Twist, TwistStamped
from rclpy.node import Node
from std_msgs.msg import Bool, String

import websockets


class CampusBotBridge(Node):
    def __init__(self):
        super().__init__("campusbot_bridge")
        self.server = self.declare_parameter("server", "ws://localhost:3000/ws?role=robot").value
        self.stamped = self.declare_parameter("stamped", True).value
        self.frame_id = self.declare_parameter("frame_id", "").value
        self.timeout = float(self.declare_parameter("timeout", 0.6).value)

        msg_type = TwistStamped if self.stamped else Twist
        self.cmd_pub = self.create_publisher(msg_type, "cmd_vel", 10)
        self.key_pub = self.create_publisher(String, "teleop_key", 10)
        self.lid_pub = self.create_publisher(Bool, "lid_cmd", 10)
        self.order_pub = self.create_publisher(String, "campusbot/order", 10)

        # Safety: if the phone stops sending (Wi-Fi drop, app closed) while
        # the robot is moving, publish a stop.
        self._lock = threading.Lock()
        self._last_cmd = 0.0
        self._moving = False
        self.create_timer(0.1, self._watchdog)

        kind = "TwistStamped" if self.stamped else "Twist"
        self._last_key = None
        self.get_logger().info(f"Publishing app commands on cmd_vel as {kind}, server {self.server}")
        if "localhost" in self.server or "127.0.0.1" in self.server:
            self.get_logger().warn(
                "server is localhost, so this only works if the CampusBot server runs on THIS machine. "
                "If it runs on your laptop, pass -p server:=\"ws://<laptop-ip>:<port>/ws?role=robot\""
            )

    # ---- publishing ----

    def publish_twist(self, linear, angular):
        if self.stamped:
            msg = TwistStamped()
            msg.header.stamp = self.get_clock().now().to_msg()
            msg.header.frame_id = self.frame_id
            twist = msg.twist
        else:
            msg = Twist()
            twist = msg
        twist.linear.x = float(linear.get("x", 0.0))
        twist.linear.y = float(linear.get("y", 0.0))
        twist.linear.z = float(linear.get("z", 0.0))
        twist.angular.x = float(angular.get("x", 0.0))
        twist.angular.y = float(angular.get("y", 0.0))
        twist.angular.z = float(angular.get("z", 0.0))
        self.cmd_pub.publish(msg)

        moving = any(v != 0 for v in (twist.linear.x, twist.linear.y, twist.linear.z, twist.angular.z))
        with self._lock:
            self._last_cmd = time.monotonic()
            self._moving = moving

    def stop(self):
        self.publish_twist({}, {})

    def _watchdog(self):
        with self._lock:
            stale = self._moving and time.monotonic() - self._last_cmd > self.timeout
        if stale:
            self.get_logger().warn("No command from the app, stopping")
            self.stop()

    # ---- messages from the CampusBot server ----

    def on_server_message(self, msg):
        kind = msg.get("type")
        if kind == "cmd_vel":
            self.publish_twist(msg.get("linear", {}), msg.get("angular", {}))
            self.key_pub.publish(String(data=str(msg.get("key", ""))))
            key = msg.get("key")
            if key != self._last_key:  # log on change only, not on every resend
                self._last_key = key
                self.get_logger().info(
                    f"key {key!r}: linear.x={msg['linear']['x']} angular.z={msg['angular']['z']} -> published on cmd_vel"
                )
        elif kind == "lock":
            self.lid_pub.publish(Bool(data=False))
            self.get_logger().info("Lid: lock")
        elif kind == "unlock":
            self.lid_pub.publish(Bool(data=True))
            self.get_logger().info("Lid: unlock")
        elif kind == "start":
            self.order_pub.publish(String(data=json.dumps(msg)))
            self.get_logger().info(f"New order {msg.get('orderId')}: {msg.get('vendor')} -> {msg.get('dropPoint')}")


async def run(node):
    async for ws in websockets.connect(node.server, ping_interval=10):
        try:
            node.get_logger().info("Connected to the CampusBot server")
            await ws.send(json.dumps({"type": "log", "text": "ROS 2 bridge online"}))
            async for raw in ws:
                node.on_server_message(json.loads(raw))
        except websockets.ConnectionClosed:
            node.get_logger().warn("Lost the server, stopping and retrying...")
            node.stop()
            continue


def main():
    rclpy.init()
    node = CampusBotBridge()
    spinner = threading.Thread(target=rclpy.spin, args=(node,), daemon=True)
    spinner.start()
    try:
        asyncio.run(run(node))
    except KeyboardInterrupt:
        pass
    finally:
        node.stop()
        time.sleep(0.1)
        rclpy.shutdown()


if __name__ == "__main__":
    main()
