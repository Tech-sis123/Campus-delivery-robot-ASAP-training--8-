import "@fontsource-variable/inter";
import "@fontsource-variable/inter-tight";
import "./globals.css";

export const metadata = {
  title: "CampusBot",
  description: "Order food on campus and a robot brings it to you.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#F5F5F2",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
