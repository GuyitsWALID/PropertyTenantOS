import { Geist } from 'next/font/google';
import './styles.css';

const geist = Geist({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-sans',
});

export const metadata = {
  title: 'PropertyOS',
  description: 'Manage your rental properties, leases, rent, and work orders.',
};

export default function Layout({ children }) {
  return (
    <html lang="en" className={geist.variable}>
      <body>{children}</body>
    </html>
  );
}
