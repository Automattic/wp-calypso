import { activeAgencyQuery, userPurchasesQuery } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { HelpCenter } from '@automattic/data-stores';
import { useLocale } from '@automattic/i18n-utils';
import { useBreakpoint } from '@automattic/viewport-react';
import { useQuery } from '@tanstack/react-query';
import { useDispatch } from '@wordpress/data';
import { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import AsyncLoad from 'calypso/components/async-load';
import { isAllowedA4ADashboardHostname } from 'calypso/dashboard/app-a4a/routing';
import { hasCancelablePurchases } from 'calypso/dashboard/utils/purchase';
import HelpCenterWindowNotice from 'calypso/help/help-center-window-notice';
import { claimHelpCenterWindow } from 'calypso/help/utils';
import isA8CForAgencies from 'calypso/lib/a8c-for-agencies/is-a8c-for-agencies';
import { getGoogleMailServiceFamily } from 'calypso/lib/gsuite';
import { onboardingUrl } from 'calypso/lib/paths';
import { getActiveAgency } from 'calypso/state/a8c-for-agencies/agency/selectors';
import { getCurrentUser } from 'calypso/state/current-user/selectors';
import { useHelpCenterSite } from './use-help-center-site';

const importHelpCenter = () =>
	import( /* webpackChunkName: "async-load-automattic-help-center" */ '@automattic/help-center' );

const HELP_CENTER_STORE = HelpCenter.register();

type Props = {
	sectionName: string;
	loadHelpCenter: boolean;
	currentRoute: string;
};

export default function HelpCenterLoader( { sectionName, loadHelpCenter, currentRoute }: Props ) {
	const { setShowHelpCenter } = useDispatch( HELP_CENTER_STORE );
	const isDesktop = useBreakpoint( '>782px' );
	// The `help` section is the Help Center's own window, which it fills.
	const isOwnWindow = sectionName === 'help';
	const handleClose = useCallback( () => {
		setShowHelpCenter( false, undefined, true );
	}, [ setShowHelpCenter ] );

	const locale = useLocale();
	// Only read purchases another screen already fetched; fetching here would add a request to every page load.
	const { data: hasPurchases = false } = useQuery( {
		...userPurchasesQuery(),
		select: hasCancelablePurchases,
		enabled: false,
	} );
	const user = useSelector( getCurrentUser );
	const { site } = useHelpCenterSite();

	// Only the newest Help Center window is live; an older one says so instead of closing unasked.
	const [ isSuperseded, setIsSuperseded ] = useState( false );
	useEffect( () => {
		if ( ! isOwnWindow ) {
			return;
		}

		return claimHelpCenterWindow( () => setIsSuperseded( true ) );
	}, [ isOwnWindow ] );

	const opensInPopup = config.isEnabled( 'help-center/popup' ) && ! isOwnWindow;
	const popupSiteId = site?.ID;
	useEffect( () => {
		if ( ! opensInPopup ) {
			return;
		}

		// Every entry point opens the Help Center through its store, which reads this.
		window.helpCenterPopup = {
			url: `/help?popup${ popupSiteId ? `&siteId=${ popupSiteId }` : '' }`,
		};

		return () => {
			delete window.helpCenterPopup;
		};
	}, [ opensInPopup, popupSiteId ] );

	// Checkout on the A4A dashboard host doesn't run as A4A, so the host decides there. The agency
	// store isn't loaded there either, so the agency comes from the dashboard's query.
	const isOnA4ADashboardHost =
		typeof window !== 'undefined' && isAllowedA4ADashboardHostname( window.location.hostname );
	const isAgencyHelpCenter = isA8CForAgencies() || isOnA4ADashboardHost;
	const storeAgency = useSelector( getActiveAgency );
	const { data: dashboardAgency } = useQuery( {
		...activeAgencyQuery(),
		enabled: isOnA4ADashboardHost,
	} );
	const agency = isOnA4ADashboardHost ? dashboardAgency : storeAgency;

	if ( ! loadHelpCenter || opensInPopup ) {
		return null;
	}

	if ( isSuperseded ) {
		return <HelpCenterWindowNotice />;
	}

	const additionalHelpCenterProps = isAgencyHelpCenter
		? {
				newInteractionsBotSlug: 'automattic-chat-support_a4a',
				agency: agency
					? {
							id: agency.id,
							pressableId: agency?.third_party?.pressable?.pressable_id,
						}
					: null,
				product: 'a4a' as const,
			}
		: {};

	return (
		<AsyncLoad
			require={ importHelpCenter }
			placeholder={ null }
			handleClose={ handleClose }
			currentRoute={ currentRoute }
			locale={ locale }
			sectionName={ sectionName }
			site={ site }
			currentUser={ user }
			hasPurchases={ hasPurchases }
			// hide Calypso's version of the help-center on Desktop, because the Editor has its own help-center
			hidden={ sectionName === 'gutenberg-editor' && isDesktop }
			fullScreen={ isOwnWindow }
			onboardingUrl={ onboardingUrl() }
			googleMailServiceFamily={ getGoogleMailServiceFamily() }
			{ ...additionalHelpCenterProps }
		/>
	);
}
