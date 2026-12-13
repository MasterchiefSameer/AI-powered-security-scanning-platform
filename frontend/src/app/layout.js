import "./globals.css";

export const metadata = {
  title: "CodeGuard AI — Security Scanning Platform",
  description: "Upload Node.js projects, scan with Semgrep, and review AI-generated security insights.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
