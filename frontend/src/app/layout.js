import { Suspense } from 'react';
import './globals.css';
import Navbar from '@/components/Navbar';

export const metadata = {
  title: 'CodeGuard — AI Security Scanning Platform',
  description: 'Upload Node.js projects, scan with Semgrep, and review AI-generated security fixes.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-slate-50 text-slate-900 flex flex-col">
        <Suspense fallback={<div className="h-14 border-b border-slate-200 bg-white" />}>
          <Navbar />
        </Suspense>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
          {children}
        </main>
      </body>
    </html>
  );
}
