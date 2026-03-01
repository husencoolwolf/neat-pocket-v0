import Link from 'next/link';

const Navbar = () => {
  return (
    <nav style={{ background: '#333', padding: '10px 20px', color: 'white', display: 'flex', justifyContent: 'space-between' }}>
      <Link href="/dashboard" style={{ color: 'white', textDecoration: 'none', marginRight: '20px' }}>
        Home
      </Link>
      <Link href="/transactions" style={{ color: 'white', textDecoration: 'none', marginRight: '20px' }}>
        Transactions
      </Link>
      <Link href="/settings" style={{ color: 'white', textDecoration: 'none' }}>
        Settings
      </Link>
    </nav>
  );
};

export default Navbar;
