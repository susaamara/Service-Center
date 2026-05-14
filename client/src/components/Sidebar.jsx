import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

const SIDEBAR_WIDTH_EXPANDED = 240;
const SIDEBAR_WIDTH_COLLAPSED = 56;
const MOBILE_BREAKPOINT = 768;

const Sidebar = ({ storeName, navItems, currentUser, onLogout }) => {
  const { t } = useTranslation();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [openSubKey, setOpenSubKey] = useState(null);
  const location = useLocation();

  // Auto-collapse sidebar when window width is less than 768px (mobile/tablet)
  useEffect(() => {
    const checkWidth = () => {
      if (window.innerWidth < MOBILE_BREAKPOINT) {
        setIsCollapsed(true);
      }
    };
    checkWidth();
    window.addEventListener('resize', checkWidth);
    return () => window.removeEventListener('resize', checkWidth);
  }, []);

  // Auto-hide sub-menus when sidebar collapses: close any open sub-menu
  useEffect(() => {
    if (isCollapsed) setOpenSubKey(null);
  }, [isCollapsed]);

  // When route is a child path, open that parent's sub-menu; when not, close all sub-menus so previous sub-menu is not left active
  useEffect(() => {
    if (isCollapsed) return;
    const pathAndSearch = `${location.pathname}${location.search || ''}`;
    const parent = navItems.find((item) => {
      if (!item.children) return false;
      return item.children.some((c) =>
        c.path.includes('?') ? pathAndSearch === c.path || pathAndSearch.startsWith(c.path + '&') : location.pathname === c.path || location.pathname.startsWith(c.path + '/')
      );
    });
    setOpenSubKey(parent ? parent.path : null);
  }, [location.pathname, location.search, isCollapsed, navItems]);

  const toggleSidebar = () => setIsCollapsed((prev) => !prev);

  const width = isCollapsed ? SIDEBAR_WIDTH_COLLAPSED : SIDEBAR_WIDTH_EXPANDED;

  const isParentActive = (item) =>
    item.matchPaths
      ? item.matchPaths.some((p) => location.pathname === p || location.pathname.startsWith(p + '/'))
      : location.pathname === item.path;

  return (
    <aside
      className="app-sidebar"
      style={{
        width,
        minWidth: width,
        transition: 'width 0.3s ease, min-width 0.3s ease',
      }}
      aria-expanded={!isCollapsed}
    >
      <div className="sidebar-inner">
        {/* Toggle button at top */}
        <div className="sidebar-header">
          <button
            type="button"
            className="sidebar-toggle"
            onClick={toggleSidebar}
            title={isCollapsed ? t('navigation.sidebarExpand') : t('navigation.sidebarCollapse')}
            aria-label={isCollapsed ? t('navigation.sidebarExpand') : t('navigation.sidebarCollapse')}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{
                transform: isCollapsed ? 'rotate(180deg)' : 'rotate(0deg)',
                transition: 'transform 0.3s ease',
              }}
            >
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          {!isCollapsed && (
            <span className="sidebar-store-name" title={storeName}>
              {storeName}
            </span>
          )}
        </div>

        <nav className="sidebar-nav" aria-label={t('navigation.mainMenu') || 'Main menu'}>
          {navItems.map((item) => {
            const hasChildren = item.children && item.children.length > 0;
            const isActive = isParentActive(item);
            const isSubOpen = !isCollapsed && openSubKey === item.path;

            if (hasChildren) {
              const pathAndSearch = `${location.pathname}${location.search || ''}`;
              const isChildActive = item.children.some((c) => {
                if (c.path.includes('?')) return pathAndSearch === c.path || pathAndSearch.startsWith(c.path + '&');
                // If current URL has query params, don't mark the plain path child as active.
                // Example: /masters?tab=units should not highlight child "/masters".
                const exact = location.pathname === c.path;
                const nested = location.pathname.startsWith(c.path + '/');
                return (exact && !location.search) || nested;
              });
              return (
                <div key={item.path} className="sidebar-item-with-children">
                  <div className="sidebar-parent-row">
                    <Link
                      to={item.path}
                      className={`sidebar-link ${isActive || isChildActive ? 'active' : ''}`}
                      title={item.label}
                      data-icon-color={item.iconColor || ''}
                    >
                      <span className="sidebar-link-icon" style={item.iconColor ? { backgroundColor: item.iconColor, color: '#fff', borderRadius: 8, padding: 5 } : undefined}>
                        {item.icon}
                      </span>
                      {!isCollapsed && (
                        <span className="sidebar-link-label">
                          {item.label}
                          {item.shortcut && (
                            <kbd className="sidebar-link-kbd">{item.shortcut}</kbd>
                          )}
                        </span>
                      )}
                    </Link>
                    {!isCollapsed && (
                      <button
                        type="button"
                        className="sidebar-sub-toggle"
                        onClick={() => setOpenSubKey((k) => (k === item.path ? null : item.path))}
                        aria-expanded={isSubOpen}
                        title={isSubOpen ? t('navigation.collapseSubmenu') : t('navigation.expandSubmenu')}
                        aria-label={isSubOpen ? t('navigation.collapseSubmenu') : t('navigation.expandSubmenu')}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ transform: isSubOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s ease' }}>
                          <path d="M6 9l6 6 6-6" />
                        </svg>
                      </button>
                    )}
                  </div>
                  {/* Sub-menu: auto-hide when sidebar is collapsed */}
                  {isSubOpen && (
                    <div className="sidebar-submenu">
                      {item.children.map((child) => {
                        const pathAndSearch = `${location.pathname}${location.search || ''}`;
                        const childActive = child.path.includes('?')
                          ? pathAndSearch === child.path || pathAndSearch.startsWith(child.path + '&')
                          : (() => {
                              const exact = location.pathname === child.path;
                              const nested = location.pathname.startsWith(child.path + '/');
                              return (exact && !location.search) || nested;
                            })();
                        return (
                          <Link
                            key={child.path}
                            to={child.path}
                            className={`sidebar-link sidebar-sublink ${childActive ? 'active' : ''}`}
                            title={child.label}
                            data-icon-color={item.iconColor || ''}
                          >
                            {child.icon ? (
                              <span className="sidebar-link-icon sidebar-sublink-icon" style={item.iconColor ? { backgroundColor: item.iconColor, color: '#fff', borderRadius: 6, padding: 4 } : undefined}>{child.icon}</span>
                            ) : item.iconColor ? (
                              <span className="sidebar-link-icon sidebar-sublink-icon sidebar-sublink-dot" style={{ backgroundColor: item.iconColor }} />
                            ) : null}
                            <span className="sidebar-link-label">
                              {child.label}
                              {child.shortcut && (
                                <kbd className="sidebar-link-kbd">Alt+{child.shortcut}</kbd>
                              )}
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

            return (
              <Link
                key={item.path}
                to={item.path}
                className={`sidebar-link ${isActive ? 'active' : ''}`}
                title={item.label}
                data-icon-color={item.iconColor || ''}
              >
                <span className="sidebar-link-icon" style={item.icon ? (item.iconColor ? { backgroundColor: item.iconColor, color: '#fff', borderRadius: 8, padding: 5 } : undefined) : undefined}>
                  {item.icon}
                </span>
                {!isCollapsed && (
                  <span className="sidebar-link-label">
                    {item.label}
                    {item.shortcut && (
                      <kbd className="sidebar-link-kbd">{item.shortcut}</kbd>
                    )}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="sidebar-link logout-button"
            onClick={onLogout}
            title={currentUser?.username || t('navigation.logout')}
            aria-label={currentUser?.username ? `${t('navigation.logout')} (${currentUser.username})` : t('navigation.logout')}
          >
            <span className="sidebar-link-icon">
              <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
            </span>
            {!isCollapsed && (
              <span className="sidebar-link-label">{currentUser?.username || 'Logout'}</span>
            )}
          </button>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
