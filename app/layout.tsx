import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' })

export const metadata: Metadata = {
  title: 'FixPoint · Book a repair diagnosis',
  description: 'Book a phone or laptop diagnosis at FixPoint. See open times before you share any details.',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={inter.variable}>
      {/* Browser extensions add attributes to <body> before React hydrates (seen: location="localhost").
          This only ignores attribute differences on <body> itself; everything inside is still checked. */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  )
}
