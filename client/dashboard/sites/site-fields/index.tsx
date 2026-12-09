import { HostingFeatures, JetpackModules } from '@automattic/api-core';
import {
	siteLastBackupQuery,
	siteMediaStorageQuery,
	siteEngagementStatsQuery,
	siteUptimeQuery,
} from '@automattic/api-queries';
import { formatNumber } from '@automattic/number-formatters';
import { useQuery } from '@tanstack/react-query';
import { __experimentalVStack as VStack } from '@wordpress/components';
import { useResizeObserver } from '@wordpress/compose';
import { __ } from '@wordpress/i18n';
import { Link as UILink } from '@wordpress/ui';
import { useInView } from 'react-intersection-observer';
import { useAnalytics } from '../../app/analytics';
import ComponentViewTracker from '../../components/component-view-tracker';
import SiteIcon from '../../components/site-icon';
import { Text } from '../../components/text';
import { TextBlur } from '../../components/text-blur';
import TimeSince from '../../components/time-since';
import { wpcomLink } from '../../utils/link';
import { hasHostingFeature, hasJetpackModule } from '../../utils/site-features';
import { useAiLaunchpad } from '../hooks/use-ai-launchpad';
import SitePreview from '../site-preview/components/site-preview';
import { getStorageUsagePercent } from '../storage/utils';
import { getVisibilityLabels } from '../visibility/utils';
import {
	PlanAwaitingCheckout,
	PlanPreview,
	useSiteAwaitingCheckout,
	useSiteIsPreview,
} from './plan-awaiting-checkout';
import { PlanExpiryStatus } from './plan-expiry-status';
import type { SiteBlockingStatus, SiteVisibility } from '../../types';
import type { Site, WowFunnelPendingSite } from '@automattic/api-core';

export function IneligibleIndicator() {
	return <Text color="#CCCCCC">-</Text>;
}

export function Preview( { site }: { site: Site } ) {
	const [ resizeListener, { width } ] = useResizeObserver();
	const { is_deleted, is_private, URL: url } = site;
	// If the site is a private A8C site, X-Frame-Options is set to same
	// origin.
	const iframeDisabled = is_deleted || ( site.is_a8c && is_private );
	return (
		<div
			style={ {
				display: 'block',
				height: '100%',
				width: '100%',
				borderRadius: 'inherit',
				overflow: 'hidden',
			} }
		>
			{ resizeListener }
			{ iframeDisabled && (
				<div
					style={ {
						fontSize: '24px',
						display: 'flex',
						alignItems: 'center',
						justifyContent: 'center',
						height: '100%',
					} }
				>
					<SiteIcon site={ site } />
				</div>
			) }
			{ width && ! iframeDisabled && (
				<SitePreview url={ url } scale={ width / 1200 } height={ 1200 } />
			) }
		</div>
	);
}

export function AsyncEngagementStat( {
	site,
	type,
}: {
	site?: Site;
	type: 'visitors' | 'views' | 'likes';
} ) {
	const { ref, inView } = useInView( { triggerOnce: true, fallbackInView: true } );
	const isEligible =
		! site?.is_deleted && ( ! site?.jetpack || hasJetpackModule( site, JetpackModules.STATS ) );

	const { data: stats, isLoading } = useQuery( {
		...siteEngagementStatsQuery( site?.ID ?? 0 ),
		enabled: !! site?.ID && isEligible && inView,
	} );

	const isPending = ! site || isLoading;
	const renderContent = () => {
		if ( isPending ) {
			return '100';
		}

		if ( ! isEligible ) {
			return <IneligibleIndicator />;
		}

		const value = stats?.currentData[ type ];
		return typeof value === 'number' ? formatNumber( value ) : value;
	};

	return (
		<span ref={ ref }>
			<TextBlur isBlurred={ isPending }>{ renderContent() }</TextBlur>
		</span>
	);
}

export function EngagementStat( { value }: { value: number | null } ) {
	return typeof value !== 'number' ? <IneligibleIndicator /> : value;
}

export function LastBackup( { site }: { site?: Site } ) {
	const { ref, inView } = useInView( { triggerOnce: true, fallbackInView: true } );
	const isEligible = site && hasHostingFeature( site, HostingFeatures.BACKUPS_SELF_SERVE );

	const {
		data: lastBackup,
		isLoading,
		isError,
	} = useQuery( {
		...siteLastBackupQuery( site?.ID ?? 0 ),
		enabled: !! site?.ID && isEligible && inView,
	} );

	const isPending = ! site || isLoading;
	const renderContent = () => {
		if ( isPending ) {
			return 'Unknown';
		}

		if ( ! isEligible ) {
			return <IneligibleIndicator />;
		}

		if ( ! lastBackup || isError ) {
			return <IneligibleIndicator />;
		}

		return <TimeSince timestamp={ lastBackup.published } />;
	};

	return (
		<span ref={ ref }>
			<TextBlur isBlurred={ isPending }>{ renderContent() }</TextBlur>
		</span>
	);
}

export function Uptime( { site }: { site?: Site } ) {
	const { ref, inView } = useInView( { triggerOnce: true, fallbackInView: true } );
	const isEligible = site && hasJetpackModule( site, JetpackModules.MONITOR );

	const { data: uptime, isLoading } = useQuery( {
		...siteUptimeQuery( site?.ID ?? 0, 'week' ),
		enabled: !! site?.ID && isEligible && inView,
	} );

	const isPending = ! site || isLoading;
	const renderContent = () => {
		if ( isPending ) {
			return '100%';
		}

		if ( ! isEligible ) {
			return <IneligibleIndicator />;
		}

		return uptime ? `${ uptime }%` : <IneligibleIndicator />;
	};

	return (
		<span ref={ ref }>
			<TextBlur isBlurred={ isPending }>{ renderContent() }</TextBlur>
		</span>
	);
}

export function MediaStorage( { site }: { site?: Site } ) {
	const { ref, inView } = useInView( {
		triggerOnce: true,
		fallbackInView: true,
	} );

	const { data: mediaStorage, isLoading } = useQuery( {
		...siteMediaStorageQuery( site?.ID ?? 0 ),
		enabled: !! site?.ID && inView,
	} );

	const isPending = ! site || isLoading;
	const renderContent = () => {
		if ( isPending ) {
			return '100%';
		}

		if ( ! mediaStorage ) {
			return <IneligibleIndicator />;
		}

		return `${ getStorageUsagePercent( mediaStorage ) }%`;
	};

	return (
		<span ref={ ref }>
			<TextBlur isBlurred={ isPending }>{ renderContent() }</TextBlur>
		</span>
	);
}

function SiteLaunchNag( { site }: { site: Site } ) {
	const { ID: siteId, slug: siteSlug } = site;
	const { recordTracksEvent } = useAnalytics();
	const { isCompleted, isNoGuidance, setupUrl } = useAiLaunchpad( siteSlug );
	// A preview has nothing to set up: it is finished by buying it (see the plan column).
	const { isPreview } = useSiteIsPreview( site );

	if ( isCompleted || isNoGuidance || isPreview ) {
		return null;
	}

	const href = setupUrl ?? wpcomLink( `/home/${ siteSlug }` );

	// TODO: We have to fix the obscured focus ring issue as the dataview's field value container
	// uses `overflow:hidden` to prevent any of the fields from overflowing.
	return (
		<>
			<ComponentViewTracker
				eventName="calypso_dashboard_sites_site_launch_nag_impression"
				properties={ { site_id: siteId } }
			/>
			<UILink
				openInNewTab
				href={ href }
				onClick={ () => {
					recordTracksEvent( 'calypso_dashboard_sites_site_launch_nag_click', {
						site_id: siteId,
					} );
				} }
			>
				{ __( 'Finish setup' ) }
			</UILink>
		</>
	);
}

export function Visibility( {
	site,
	visibility,
	status,
	isLaunched,
}: {
	site: Site;
	visibility: SiteVisibility;
	status: SiteBlockingStatus;
	isLaunched?: boolean;
} ) {
	const visibilityLabels = getVisibilityLabels();
	return (
		<VStack spacing={ 1 }>
			<span>{ visibilityLabels[ visibility ] }</span>
			{ /* We don't want to show LaunchNag if there is any pending status. */ }
			{ ! status && ! isLaunched && <SiteLaunchNag site={ site } /> }
		</VStack>
	);
}

/**
 * The line under the plan name: where to finish buying a site held for checkout or a
 * preview site, or else how the plan's expiry stands. One place that decides which, so the plan cell
 * does not.
 *
 * This does not keep the page's own elements stable when the held-site lookup answers: one of the
 * two is still unmounted for the other, as the expiry status already mounts once its purchase
 * loads. The span above is what stays put.
 */
function PlanSubStatus( {
	site,
	awaitingCheckout,
	isPreview,
}: {
	site: Site;
	awaitingCheckout: WowFunnelPendingSite | undefined;
	isPreview: boolean;
} ) {
	if ( awaitingCheckout ) {
		return <PlanAwaitingCheckout pending={ awaitingCheckout } />;
	}

	if ( isPreview ) {
		return <PlanPreview site={ site } />;
	}

	return <PlanExpiryStatus site={ site } />;
}

function planLabel(
	value: string,
	awaitingCheckout: WowFunnelPendingSite | undefined,
	isPreview: boolean
): string {
	if ( awaitingCheckout ) {
		return __( 'Awaiting checkout' );
	}
	return isPreview ? __( 'Preview' ) : value;
}

export function Plan( {
	site,
	isSelfHostedJetpackConnected,
	isJetpack,
	value,
}: {
	site: Site;
	isSelfHostedJetpackConnected: boolean;
	isJetpack: boolean;
	value: string;
} ) {
	const awaitingCheckout = useSiteAwaitingCheckout( site );
	const { isPreview } = useSiteIsPreview( site );

	if ( isSelfHostedJetpackConnected ) {
		if ( ! isJetpack ) {
			return <IneligibleIndicator />;
		}
		return <span>{ value }</span>;
	}

	return (
		<VStack spacing={ 1 }>
			{ /* The same span either way, with only its text changing: the answer arrives after
			     first paint, and swapping elements across that boundary crashes under Google
			     Translate (react/react#11538). */ }
			<span>{ planLabel( value, awaitingCheckout, isPreview ) }</span>
			<PlanSubStatus site={ site } awaitingCheckout={ awaitingCheckout } isPreview={ isPreview } />
		</VStack>
	);
}
