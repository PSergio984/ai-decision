import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Visual AI Workflow",
  description: "Visual AI Workflow — React Flow canvas where each prompt branches YES/NO via Inngest + OpenAI",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
