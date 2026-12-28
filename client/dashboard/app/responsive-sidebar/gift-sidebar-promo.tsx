import { isEnabled } from '@automattic/calypso-config';
import { localizeUrl } from '@automattic/i18n-utils';
import { useViewportMatch } from '@wordpress/compose';
import { __ } from '@wordpress/i18n';
import { isBlackFriday2026Active } from 'calypso/lib/promotions/black-friday-2026';
import SidebarPromoCard from '../../agency/components/sidebar-promo/sidebar-promo-card';
import { useAnalytics } from '../analytics';
import { useAppContext } from '../context';
import giftImage from './gift-sidebar-promo.webp';

import './gift-sidebar-promo.scss';

/**
 * Sits outside the sidebar navigator, like `BlackFridaySidebarPromo`. Desktop
 * only: the mobile drawer has little room left above it.
 */
export function GiftSidebarPromo() {
	const { supports } = useAppContext();
	const { recordTracksEvent } = useAnalytics();
	const isDesktop = useViewportMatch( 'medium' );

	if (
		supports.agency ||
		supports.agencyClient ||
		! isDesktop ||
		! isEnabled( 'wpcom-gift/dashboard-promo' ) ||
		isBlackFriday2026Active()
	) {
		return null;
	}

	return (
		<SidebarPromoCard
			id="wpcom-gift"
			media={
				<img
					className="dashboard-gift-sidebar-promo__image"
					src={ giftImage }
					alt=""
					width={ 800 }
					height={ 400 }
				/>
			}
			title={ __( 'Gift a place on the web' ) }
			description={ __( 'This holiday season, give someone special a site on WordPress.com.' ) }
			cta={ {
				label: __( 'Learn more' ),
				href: localizeUrl( 'https://wordpress.com/gift-a-website/' ),
			} }
			onView={ () => recordTracksEvent( 'calypso_wpcom_gift_dashboard_sidebar_promo_view' ) }
			onClick={ () => recordTracksEvent( 'calypso_wpcom_gift_dashboard_sidebar_promo_click' ) }
		/>
	);
}
