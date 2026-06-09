import './globals.css'

export const metadata = {
  title: 'Chronicle',
  description: 'Passive career documentation. Captures what you do and what comes of it.'
}

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full">{children}</body>
    </html>
  )
}
