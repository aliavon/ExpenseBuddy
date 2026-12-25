import React, { useMemo, useState } from 'react';
import { Navigation } from 'baseui/side-navigation';
import { Drawer, ANCHOR } from 'baseui/drawer';
import { useLocation, useNavigate } from 'react-router-dom';
import { Block } from 'baseui/block';
import { LabelMedium, ParagraphSmall } from 'baseui/typography';
import { Avatar } from 'baseui/avatar';
import { toaster } from 'baseui/toast';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../contexts/AuthContext';
import routes from '../../constants/routes';
import { BREAKPOINT, MIN_TOUCH_TARGET } from '../../constants/breakpoints';
import useBreakpoint from '../../hooks/use-breakpoint';
import UserProfile from '../profile/UserProfile';
import { navItems } from './constants';

function resolveActiveNavItemId(pathname) {
  if (
    pathname === routes.shoppingLists ||
    pathname.startsWith(`${routes.shoppingLists}/`)
  ) {
    return routes.shoppingLists;
  }
  return pathname;
}

const SideNav = () => {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const breakpoint = useBreakpoint();
  const isDesktop = breakpoint === BREAKPOINT.DESKTOP;
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const items = useMemo(
    () => navItems.map(({ titleKey, itemId }) => ({ title: t(titleKey), itemId })),
    [t]
  );

  const handleNavChange = ({ event, item }) => {
    event.preventDefault();
    navigate(item.itemId);
    setIsMenuOpen(false);
  };

  const handleLogout = async () => {
    try {
      await logout();
      toaster.positive(t('nav.loggedOut'));
      navigate('/login');
    } catch (error) {
      console.error('Logout error:', error);
      toaster.negative(t('nav.logoutError'));
    }
  };

  const openProfile = () => {
    setIsMenuOpen(false);
    setIsProfileOpen(true);
  };

  if (navItems.length === 1) {
    return null;
  }

  const fullName = user ? `${user.firstName} ${user.lastName}` : '';

  const navContent = (
    <Block
      height="100%"
      backgroundColor="primary50"
      display="flex"
      flexDirection="column"
    >
      {/* User info section - clickable */}
      <Block
        padding="scale600"
        borderBottom="1px solid"
        borderColor="primary100"
      >
        <Block
          display="flex"
          alignItems="center"
          marginBottom="scale400"
          onClick={openProfile}
          style={{
            cursor: 'pointer',
            minHeight: `${MIN_TOUCH_TARGET}px`,
            ':hover': {
              backgroundColor: 'rgba(0, 0, 0, 0.05)',
            },
          }}
          padding="scale300"
          borderRadius="scale200"
          $hover={{
            backgroundColor: 'rgba(0, 0, 0, 0.05)',
          }}
        >
          <Avatar
            name={user ? fullName : t('nav.userFallback')}
            size="scale1000"
          />
          <Block marginLeft="scale400" flex="1">
            <LabelMedium>
              {user ? fullName : t('common.loading')}
            </LabelMedium>
            <ParagraphSmall color="contentSecondary">
              {user?.familyId ? t('nav.inFamily') : t('nav.noFamily')}
            </ParagraphSmall>
            <ParagraphSmall color="contentSecondary">
              {user?.roleInFamily
                ? t(`profile.family.roles.${user.roleInFamily}`, { defaultValue: user.roleInFamily })
                : ''}
            </ParagraphSmall>
          </Block>
          <ParagraphSmall color="contentSecondary">
            ⚙️
          </ParagraphSmall>
        </Block>

      </Block>

      {/* Navigation */}
      <Block flex="1" overrides={{ Block: { style: { overflowY: 'auto' } } }}>
        <Navigation
          items={items}
          activeItemId={resolveActiveNavItemId(location.pathname)}
          onChange={handleNavChange}
          overrides={{
            NavItem: {
              style: { minHeight: `${MIN_TOUCH_TARGET}px`, display: 'flex', alignItems: 'center' },
            },
          }}
        />
      </Block>
    </Block>
  );

  return (
    <>
      {isDesktop ? (
        navContent
      ) : (
        <Block
          display="flex"
          alignItems="center"
          backgroundColor="primary50"
          padding="scale300"
          testid="nav-topbar"
          overrides={{ Block: { style: { boxSizing: 'border-box', maxWidth: '100%' } } }}
        >
          <button
            type="button"
            data-testid="nav-menu-button"
            aria-label={isMenuOpen ? t('nav.closeMenu') : t('nav.openMenu')}
            aria-expanded={isMenuOpen}
            onClick={() => setIsMenuOpen(open => !open)}
            style={{
              minWidth: `${MIN_TOUCH_TARGET}px`,
              minHeight: `${MIN_TOUCH_TARGET}px`,
              fontSize: '24px',
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
            }}
          >
            ☰
          </button>
          <Drawer
            isOpen={isMenuOpen}
            onClose={() => setIsMenuOpen(false)}
            anchor={ANCHOR.left}
            autoFocus={false}
          >
            {navContent}
          </Drawer>
        </Block>
      )}

      {/* User Profile Sidebar */}
      <UserProfile
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        onLogout={handleLogout}
      />
    </>
  );
};
export default SideNav;
