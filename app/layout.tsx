import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Image → A4 PDF",
  description: "Pack images into A4 PDF pages",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
