import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "UNC Charlotte | Licensure Assistant",
  description:
    "Experimental professional licensure research prototype. Verified local workbook retrieval.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
