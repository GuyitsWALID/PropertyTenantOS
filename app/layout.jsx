import './styles.css';

export const metadata = {
  title: 'PropertyOS',
  description: 'Manage your rental properties, leases, rent, and work orders.',
};

export default function Layout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
