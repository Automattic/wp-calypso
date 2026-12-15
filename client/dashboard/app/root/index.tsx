import { isEnabled } from '@automattic/calypso-config';
import { WordPressLogo } from '@automattic/components/src/logos/wordpress-logo';
import { useQueryClient, useIsFetching, useIsMutating } from '@tanstack/react-query';
import { CatchNotFound, Outlet, useRouterState, useRouter } from '@tanstack/react-router';
import clsx from 'clsx';
import {
	Suspense,
	lazy,
	useCallback,
	useEffect,
	useRef,
	useState,
	useMemo,
	useSyncExternalStore,
} from 'react';
import { setRouteRegion } from 'calypso/lib/bilmur-spa/module';
import { LoadingLine } from '../../components/loading-line';
import { PageViewTracker } from '../../components/page-view-tracker';
import { isDashboardBackport } from '../../utils/is-dashboard-backport';
import NotFound from '../404';
import AccountRecoveryInterstitial from '../account-recovery-interstitial';
import AgentsManagerLoader from '../agents-manager/agents-manager-loader';
import { bumpStat, useAnalytics } from '../analytics';
import { CheckoutSuccessFlashMessage } from '../checkout-success-flash/checkout-success-flash-message';
import { RenewalSuccessFlashMessage } from '../checkout-success-flash/renewal-success-flash-message';
import CommandPalette from '../command-palette';
import { useAppContext } from '../context';
import DefaultHelpCenter from '../help-center/help-center';
import { getStalledNavigationProperties } from '../logger/stalled-navigation';
import MutationErrorTracker from '../mutation-error-tracker';
import { NavigationBlockerRegistry } from '../navigation-blocker';
import Notifications from '../notifications';
import { getInboxLocation, type NotificationsPanelView } from '../notifications/panel-view';
import { useOmnibarEvent } from '../omnibar/events';
import { useSyncOmnibarSite } from '../omnibar/site';
import ResponsiveSidebar from '../responsive-sidebar';
import { ResurrectedWelcomeModalGate } from '../resurrected-welcome-modal';
import Snackbars from '../snackbars';
import { useTrackVisitedAreas } from '../survicate/use-visit-counter';
import './style.scss';

const WebpackBuildMonitor = lazy(
	() =>
		import(
			/* webpackChunkName: "async-webpack-build-monitor" */ 'calypso/components/webpack-build-monitor'
		)
);

const SLOW_THRESHOLD_MS = 100;
const VERY_SLOW_THRESHOLD_MS = 6000;

// E2E tests append this suffix to the browser user agent (see
// test/e2e playwright.config.ts). Detecting it lets us suppress the welcome
// modal so it doesn't interfere with unrelated tests.
function isE2ETest(): boolean {
	return typeof navigator !== 'undefined' && navigator.userAgent.includes( 'wp-e2e-tests' );
}

function Root() {
	const isAccountRecoveryInterstitialEnabled = isEnabled(
		'dashboard/account-recovery-interstitial'
	);
	const { name, supports, components, LoadingLogo = WordPressLogo } = useAppContext();
	const HelpCenter = components.helpCenter ?? DefaultHelpCenter;
	const isResurrectedWelcomeModalEnabled =
		supports.resurrectedWelcomeModal && ! isDashboardBackport() && ! isE2ETest();
	const isFetching = useIsFetching();
	const isMutating = useIsMutating();
	const router = useRouter();
	const queryClient = useQueryClient();
	const queryCache = queryClient.getQueryCache();
	const [ isSidebarOpen, setIsSidebarOpen ] = useState( false );
	const [ resurrectedModalState, setResurrectedModalState ] = useState<
		'pending' | 'eligible' | 'ineligible'
	>( isResurrectedWelcomeModalEnabled ? 'pending' : 'ineligible' );
	const closeSidebar = useCallback( () => setIsSidebarOpen( false ), [ setIsSidebarOpen ] );
	const handleResurrectedModalEligibility = useCallback( ( willDisplay: boolean ) => {
		setResurrectedModalState( ( state ) => {
			if ( state !== 'pending' ) {
				return state;
			}

			return willDisplay ? 'eligible' : 'ineligible';
		} );
	}, [] );

	useSyncOmnibarSite();
	useTrackVisitedAreas();
	useOmnibarEvent( 'mobileMenu', () => setIsSidebarOpen( ( v ) => ! v ) );

	const loadingQueryRequestedFullPageLoader = useSyncExternalStore(
		( onStoreChange ) => queryCache.subscribe( onStoreChange ),
		() => {
			const runningQueries = queryClient.getQueryCache().findAll( { fetchStatus: 'fetching' } );
			return runningQueries.some(
				( query ) => query.meta?.fullPageLoader && query.state.status === 'pending'
			);
		}
	);

	const { routeMeta, pendingHref, isInitialLoad, pathname, isFullscreen } = useRouterState( {
		select: ( state ) => ( {
			routeMeta: state.matches.map( ( match ) => match.meta! ).filter( Boolean ),
			// A navigation that replaces a pending one keeps the router pending, so the
			// location tells them apart.
			pendingHref: state.status === 'pending' ? state.location.href : null,
			pathname: state.location.pathname,
			isFullscreen: state.matches.some( ( match ) => match.staticData?.isFullscreen ),

			// A little trick after investigation router state: it will initially be
			// empty, but remain set after subsequent navigations.
			// https://tanstack.com/router/latest/docs/framework/react/api/router/RouterStateType#resolvedlocation-property
			isInitialLoad: ! state.resolvedLocation,
		} ),
	} );

	const isNotificationsInboxShown = useRouterState( {
		select: ( state ) => state.matches.some( ( match ) => match.routeId === '/notifications' ),
	} );
	const openNotificationsInbox = useCallback(
		( view: NotificationsPanelView ) => router.navigate( getInboxLocation( view ) ),
		[ router ]
	);

	const isNavigating = pendingHref !== null;
	const [ navigationTime, setNavigationTime ] = useState< 'none' | 'slow' | 'veryslow' >( 'none' );
	const isSlowNavigation = isNavigating && navigationTime === 'slow';
	const isVerySlowNavigation = isNavigating && navigationTime === 'veryslow';
	const { recordTracksEvent } = useAnalytics();
	const stalledNavigationStart = useRef< number | null >( null );

	useEffect( () => {
		let slowTimeout: NodeJS.Timeout;
		let verySlowTimeout: NodeJS.Timeout;
		if ( stalledNavigationStart.current !== null ) {
			recordTracksEvent( 'calypso_dashboard_navigation_stalled_end', {
				duration_ms: Date.now() - stalledNavigationStart.current,
				outcome: pendingHref === null ? 'finished' : 'superseded',
			} );
			stalledNavigationStart.current = null;
		}
		if ( pendingHref !== null ) {
			const startedAt = Date.now();
			slowTimeout = setTimeout( () => setNavigationTime( 'slow' ), SLOW_THRESHOLD_MS );
			verySlowTimeout = setTimeout( () => {
				const leafRouteId = router
					.getMatchedRoutes( router.state.location.pathname )[ 0 ]
					.at( -1 )?.id;
				if ( leafRouteId ) {
					bumpStat(
						'hd-very-slow-nav',
						// Tries to make the stats in the backend more readable. It isn't strictly necessary.
						// Removes leading and trailing slashes, replaces other slashes with dashes, removes $ from router path params.
						leafRouteId
							.replace( /^\//g, '' )
							.replace( /\/$/g, '' )
							.replace( /\//g, '-' )
							.replace( /\$/g, '' )
					);
				}
				setNavigationTime( 'veryslow' );
				// Sent through Tracks, which doesn't use the API transport a stalled navigation may be waiting on.
				stalledNavigationStart.current = startedAt;
				recordTracksEvent(
					'calypso_dashboard_navigation_stalled',
					getStalledNavigationProperties( router, queryClient )
				);
			}, VERY_SLOW_THRESHOLD_MS );
		} else {
			setNavigationTime( 'none' );
		}
		return () => {
			clearTimeout( slowTimeout );
			clearTimeout( verySlowTimeout );
		};
	}, [ pendingHref, router, queryClient, recordTracksEvent ] );

	const title = useMemo( () => {
		return routeMeta
			.map( ( metas ) => metas.find( ( meta ) => meta?.title )?.title )
			.filter( Boolean )
			.reverse()
			.join( ' ‹ ' );
	}, [ routeMeta ] );

	const renderBody = () => {
		if ( isVerySlowNavigation ) {
			return null;
		}

		return (
			<div className="dashboard-root__body">
				{ ! isFullscreen && (
					<ResponsiveSidebar isOpen={ isSidebarOpen } onClose={ closeSidebar } />
				) }
				<div className="dashboard-root__content">
					<main ref={ setRouteRegion }>
						<CatchNotFound fallback={ NotFound }>
							<Outlet />
						</CatchNotFound>
					</main>
				</div>
			</div>
		);
	};

	useEffect( () => {
		document.title = title ? `${ title } – ${ name }` : name;
	}, [ name, title ] );

	return (
		<div className={ clsx( 'dashboard-root__layout', { 'is-fullscreen': isFullscreen } ) }>
			{ ( isFetching > 0 || isMutating > 0 || isSlowNavigation ) && (
				<LoadingLine
					variant={
						isSlowNavigation || loadingQueryRequestedFullPageLoader ? 'progress' : 'spinner'
					}
					progressDuration={ `${ VERY_SLOW_THRESHOLD_MS }ms` }
				/>
			) }
			{ ( isInitialLoad || isVerySlowNavigation ) && <LoadingLogo className="wpcom-site__logo" /> }
			{ renderBody() }
			{ supports.commandPalette && <CommandPalette /> }
			{ supports.notifications && (
				<Notifications
					anchor
					isInboxShown={ isNotificationsInboxShown }
					onOpenInbox={
						isEnabled( 'notifications/full-view' ) ? openNotificationsInbox : undefined
					}
				/>
			) }
			{ supports.help && <HelpCenter /> }
			<AgentsManagerLoader pathname={ pathname } />
			<Snackbars />
			<CheckoutSuccessFlashMessage />
			<RenewalSuccessFlashMessage />
			{ isResurrectedWelcomeModalEnabled && (
				<ResurrectedWelcomeModalGate onEligibilityResolved={ handleResurrectedModalEligibility } />
			) }
			{ resurrectedModalState === 'ineligible' && isAccountRecoveryInterstitialEnabled && (
				<AccountRecoveryInterstitial />
			) }
			<PageViewTracker />
			<MutationErrorTracker />
			<NavigationBlockerRegistry />
			{ 'development' === process.env.NODE_ENV && (
				<Suspense fallback={ null }>
					<WebpackBuildMonitor />
				</Suspense>
			) }
		</div>
	);
}

export default Root;
