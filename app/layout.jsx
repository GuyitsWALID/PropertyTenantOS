import { Newsreader, Source_Sans_3 } from 'next/font/google';
import './styles.css';
import './property.css';

const sourceSans = Source_Sans_3({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-sans',
});

const newsreader = Newsreader({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-serif',
  axes: ['opsz'],
});

export const metadata = {
  title: 'PropertyOS',
  description: 'Manage your rental properties, leases, rent, and work orders.',
};

export default function Layout({ children }) {
  return (
    <html lang="en" className={`${sourceSans.variable} ${newsreader.variable}`}>
      <body>{children}</body>
    </html>
  );
}
