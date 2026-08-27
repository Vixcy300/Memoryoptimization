gitimport React from 'react';
import { NavLink } from 'react-router-dom';
import { Cpu } from 'lucide-react';
import classes from './Navbar.module.css';

const Navbar = () => {
  return (
    <nav className={classes.navbar}>
      <div className={classes.logoContainer}>
        <Cpu className={classes.logoIcon} size={28} />
        <h1 className={classes.logoText}>CacheProfiler<span style={{ color: 'var(--accent-primary)' }}>.</span></h1>
      </div>
      <div className={classes.navLinks}>
        <NavLink to="/" className={({ isActive }) => isActive ? `${classes.navLink} ${classes.active}` : classes.navLink}>
          <span>Config</span>
        </NavLink>
        <NavLink to="/simulation" className={({ isActive }) => isActive ? `${classes.navLink} ${classes.active}` : classes.navLink}>
          <span>Live Telemetry</span>
        </NavLink>
        <NavLink to="/compare" className={({ isActive }) => isActive ? `${classes.navLink} ${classes.active}` : classes.navLink}>
          <span>A/B Compare</span>
        </NavLink>
        <NavLink to="/analysis" className={({ isActive }) => isActive ? `${classes.navLink} ${classes.active}` : classes.navLink}>
          <span>Insights</span>
        </NavLink>
      </div>
    </nav>
  );
};

export default Navbar;
