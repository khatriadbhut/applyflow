import type { Metadata } from "next";
import "./globals.css";
import "./studio.css";
import "./career.css";
import "./apply-flow.css";
import "./desk.css";

export const metadata: Metadata = {
  title: "Applyflow",
  description: "Application links, resumes, mail drafts and connected sources in one workspace.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
