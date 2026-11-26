import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Code Mentor — Learn through code review",
  description: "Get guiding questions and small hints that help you find your own code fixes.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
