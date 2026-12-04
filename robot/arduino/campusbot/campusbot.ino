// CampusBot: Arduino Nano firmware
// Reads commands from the Raspberry Pi over USB serial (115200 baud)
// and drives two DC motors through an L298N, plus the lid lock.
//
//   M<left>,<right>   wheel power -255..255, e.g. M180,-180 (from /cmd_vel)
//   S stop    K lock lid    U unlock lid    O order started (blink)
//   F B L R   forward, back, left, right at fixed power (for bench tests)
//
// Safety: if no drive command arrives for 500 ms, the motors stop.
// The app resends the command every 200 ms while a key is held.
//
// Change the pins below to match your wiring.

#include <Servo.h>

// L298N
const int ENA = 5;   // left motor speed (PWM)
const int IN1 = 7;
const int IN2 = 8;
const int ENB = 6;   // right motor speed (PWM)
const int IN3 = 9;
const int IN4 = 10;

// Lid lock: a small servo that slides a latch.
// Using a solenoid through a relay instead? Drive LID_PIN HIGH/LOW in setLid().
const int LID_PIN = 3;
const int LID_LOCKED_ANGLE = 0;
const int LID_OPEN_ANGLE = 90;

const int LED = LED_BUILTIN;
const int SPEED = 200;        // 0-255
const int TURN_SPEED = 170;
const unsigned long TIMEOUT_MS = 500;

Servo lid;
unsigned long lastDrive = 0;
bool moving = false;

void motors(int left, int right) {
  // positive = forward, negative = back, 0 = stop
  digitalWrite(IN1, left > 0);
  digitalWrite(IN2, left < 0);
  digitalWrite(IN3, right > 0);
  digitalWrite(IN4, right < 0);
  analogWrite(ENA, abs(left));
  analogWrite(ENB, abs(right));
  moving = (left != 0 || right != 0);
}

void setLid(bool open) {
  lid.write(open ? LID_OPEN_ANGLE : LID_LOCKED_ANGLE);
}

void blink(int times) {
  for (int i = 0; i < times; i++) {
    digitalWrite(LED, HIGH); delay(120);
    digitalWrite(LED, LOW);  delay(120);
  }
}

void setup() {
  Serial.begin(115200);
  Serial.setTimeout(20);
  pinMode(ENA, OUTPUT); pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(ENB, OUTPUT); pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
  pinMode(LED, OUTPUT);
  lid.attach(LID_PIN);
  setLid(false);
  motors(0, 0);
}

void loop() {
  while (Serial.available()) {
    char c = Serial.read();
    switch (c) {
      case 'M': {
        // M<left>,<right> then newline
        String line = Serial.readStringUntil('\n');
        int comma = line.indexOf(',');
        if (comma > 0) {
          int left = constrain(line.substring(0, comma).toInt(), -255, 255);
          int right = constrain(line.substring(comma + 1).toInt(), -255, 255);
          motors(left, right);
          lastDrive = millis();
        }
        break;
      }
      case 'F': motors(SPEED, SPEED); lastDrive = millis(); break;
      case 'B': motors(-SPEED, -SPEED); lastDrive = millis(); break;
      case 'L': motors(-TURN_SPEED, TURN_SPEED); lastDrive = millis(); break;
      case 'R': motors(TURN_SPEED, -TURN_SPEED); lastDrive = millis(); break;
      case 'S': motors(0, 0); break;
      case 'K': setLid(false); break;
      case 'U': setLid(true); break;
      case 'O': blink(3); break;
      default: break;
    }
  }
  if (moving && millis() - lastDrive > TIMEOUT_MS) {
    motors(0, 0);
  }
}
