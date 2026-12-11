import { __, sprintf } from '@wordpress/i18n';
import { envelope, globe, home, layout, plugins, tag } from '@wordpress/icons';
import MeSidebar from '../../account/components/account-sidebar';
import ReferralSidebar from '../../agency/earn/referrals/referral-sidebar';
import AgencySiteSidebar from '../../agency/sites/site-sidebar';
import RouterLinkButton from '../../components/router-link-button';
import {
	SidebarExpandableMenuItem,
	SidebarMenu,
	SidebarMenuItem,
} from '../../components/sidebar-menu';
import SidebarNavigator from '../../components/sidebar-navigator';
import DomainSidebar from '../../domains/components/domain-sidebar';
import { useFeaturedOffer } from '../../offers/hooks/use-offer-status';
import { useOffersPrototype } from '../../offers/store';
import { isOffersPrototypeEnabled } from '../../offers/utils';
import SiteSidebar from '../../sites/components/site-sidebar';
import { wpcomLink } from '../../utils/link';
import { useAnalytics } from '../analytics';
import { useAppContext } from '../context';
import AgencySidebar, { AgencySidebarPromo } from './agency';
import AgencyClientSidebar from './agency-client';
import { BlackFridaySidebarPromo } from './black-friday-sidebar-promo';

import './sidebar.scss';

export default function Sidebar() {
	const { Logo, name } = useAppContext();
	const { recordTracksEvent } = useAnalytics();

	return (
		<div className="dashboard-responsive-sidebar__sidebar">
			{ Logo && (
				<div className="dashboard-responsive-sidebar__logo">
					<RouterLinkButton
						/* translators: Screen reader text for link to root of the hosting dashboard. "name" is the product name, e.g. WordPress.com */
						aria-label={ sprintf( __( '%(name)s home' ), { name } ) }
						icon={ <Logo /> }
						to="/"
						onClick={ () => {
							recordTracksEvent( 'calypso_dashboard_logo_click' );
						} }
					/>
				</div>
			) }
			<SidebarNavigator>
				<SidebarNavigator.Screen path="/">
					<PrimaryMenuSidebar />
				</SidebarNavigator.Screen>
				<SidebarNavigator.Screen path="/sites/$siteSlug">
					<SiteSidebar />
				</SidebarNavigator.Screen>
				<SidebarNavigator.Screen path="/agency/sites/$siteSlug">
					<AgencySiteSidebar />
				</SidebarNavigator.Screen>
				<SidebarNavigator.Screen path="/agency/referrals/$referralId">
					<ReferralSidebar />
				</SidebarNavigator.Screen>
				<SidebarNavigator.Screen path="/domains/$domainName">
					<DomainSidebar />
				</SidebarNavigator.Screen>
				<SidebarNavigator.Screen path="/me">
					<MeSidebar />
				</SidebarNavigator.Screen>
			</SidebarNavigator>
			<AgencySidebarPromo />
			<BlackFridaySidebarPromo />
		</div>
	);
}

/** The Offers nav item, badged with the featured offer's discount while it's live. */
function OffersMenuItem() {
	const { offer, isLive } = useFeaturedOffer();
	const { surfaces, notificationSeen } = useOffersPrototype();

	if ( ! surfaces.offersPage ) {
		return null;
	}

	return (
		<SidebarMenuItem
			icon={ tag }
			to="/offers"
			badge={
				isLive && ! notificationSeen
					? `${ offer.discountLabel } ${ offer.discountNote }`
					: undefined
			}
		>
			{ __( 'Offers' ) }
		</SidebarMenuItem>
	);
}

function PrimaryMenuSidebar() {
	const { supports } = useAppContext();
	const { surfaces } = useOffersPrototype();
	const isOffersPrototype = isOffersPrototypeEnabled();

	return (
		<SidebarMenu>
			{ isOffersPrototype && surfaces.home && (
				<SidebarMenuItem icon={ home } to="/home">
					{ __( 'Home' ) }
				</SidebarMenuItem>
			) }
			{ supports.agency && <AgencySidebar /> }
			{ supports.agencyClient && <AgencyClientSidebar /> }
			{ supports.sites && (
				<SidebarMenuItem icon={ layout } to="/sites">
					{ __( 'Sites' ) }
				</SidebarMenuItem>
			) }
			{ supports.domains && (
				<SidebarMenuItem icon={ globe } to="/domains">
					{ __( 'Domains' ) }
				</SidebarMenuItem>
			) }
			{ supports.emails && (
				<SidebarMenuItem icon={ envelope } to="/emails">
					{ __( 'Emails' ) }
				</SidebarMenuItem>
			) }
			{ isOffersPrototype && <OffersMenuItem /> }
			{ supports.plugins && (
				<SidebarExpandableMenuItem label={ __( 'Plugins' ) } icon={ plugins } to="/plugins">
					<SidebarMenuItem to="/plugins/manage">{ __( 'Manage plugins' ) }</SidebarMenuItem>
					<SidebarMenuItem to="/plugins/scheduled-updates">
						{ __( 'Scheduled updates' ) }
					</SidebarMenuItem>
					<SidebarMenuItem href={ wpcomLink( '/plugins' ) }>
						{ __( 'Browse plugins' ) }
					</SidebarMenuItem>
				</SidebarExpandableMenuItem>
			) }
		</SidebarMenu>
	);
}
