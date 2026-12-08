import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "KRITI '27 | Infographics Challenge",
  description: "Audience-powered infographics challenge",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
