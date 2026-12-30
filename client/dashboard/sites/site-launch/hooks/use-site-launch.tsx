import { DotcomPlans } from '@automattic/api-core';
import { domainsQuery, siteLaunchMutation } from '@automattic/api-queries';
import { browserLocation } from '@automattic/calypso-url';
import { useIsMutating, useQuery, useMutation } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import { useMemo, useState, type ComponentType, type ReactElement } from 'react';
import { useSiteLaunchGatingVariant } from 'calypso/lib/use-site-launch-gating-variant';
import { getCurrentDashboard } from '../../../app/routing';
import { withSnackbar } from '../../../app/snackbars/with-snackbar';
import { dashboardLinkWithBackport, redirectToDashboardLink, wpcomLink } from '../../../utils/link';
import {
	isSitePlanLaunchable as getIsSitePlanLaunchable,
	isSitePlanBigSkyTrial,
	isSitePlanPaid,
} from '../../../utils/site-plan';
import { canCelebrateLaunch, requestLaunchCelebration } from '../celebration-request';
import type { Site } from '@automattic/api-core';

export type A4aLaunchModalComponent = ComponentType< {
	isLaunching: boolean;
	onClose: () => void;
	onLaunch: () => void;
} >;

type RecordTracksEvent = ( eventName: string, properties?: Record< string, unknown > ) => void;

export interface UseSiteLaunchOptions {
	tracksContext: string;
	/** Where the launch flow's Back button returns to. Defaults to the current page. */
	backTo?: string;
	/** Where the launch flow leaves the user once the site is live. Defaults to `backTo`. */
	flowDestination?: string;
	/** Where an immediate launch leaves the user. Defaults to staying on the current page. */
	postLaunchUrl?: string;
	/** Offer only paid plans in the launch flow, as for a preview site, which can't launch on Free. */
	hideFreePlan?: boolean;
	a4aLaunchUrl?: string;
	a4aLaunchModal?: A4aLaunchModalComponent;
	domainsOptions?: ReturnType< typeof domainsQuery >;
	recordTracksEvent: RecordTracksEvent;
	onLaunchError?: () => void;
}

export interface UseSiteLaunchResult {
	isLoading: boolean;
	isExperimentLoading: boolean;
	isHidden: boolean;
	isDisabled: boolean;
	isBusy: boolean;
	href?: string;
	onClick: () => void;
	modal: ReactElement | null;
}

export function useSiteLaunch(
	site: Site,
	{
		tracksContext,
		backTo,
		flowDestination,
		postLaunchUrl,
		hideFreePlan,
		a4aLaunchUrl,
		a4aLaunchModal: A4aLaunchModal,
		domainsOptions,
		recordTracksEvent,
		onLaunchError,
	}: UseSiteLaunchOptions
): UseSiteLaunchResult {
	const { data: domains = [], isLoading: isDomainsLoading } = useQuery( {
		...( domainsOptions ?? domainsQuery() ),
		select: ( data ) => data.filter( ( d ) => d.blog_id === site.ID ),
	} );

	const isSitePlanHostingTrial = site.plan?.product_slug === DotcomPlans.HOSTING_TRIAL_MONTHLY;
	const hasCustomDomain = domains.some( ( domain ) => domain.subscription_id !== null );
	const isSitePlanPaidWithCustomDomain = isSitePlanPaid( site ) && hasCustomDomain;
	const isDisabled = ! getIsSitePlanLaunchable( site );
	const shouldImmediatelyLaunch = isSitePlanHostingTrial || site.is_wpcom_staging_site;
	const launchesInPlace =
		! site.is_a4a_dev_site && ! shouldImmediatelyLaunch && isSitePlanPaidWithCustomDomain;

	const siteLaunch = siteLaunchMutation( site.ID );
	const launchMutation = useMutation(
		withSnackbar(
			{
				...siteLaunch,
				// Set here, not on `mutate()`, so it still runs if the button unmounts first.
				onSuccess: ( ...args ) => {
					siteLaunch.onSuccess?.( ...args );
					if ( launchesInPlace ) {
						requestLaunchCelebration( site.ID );
					}
				},
			},
			{
				// The celebration modal confirms a launch in place, unless the user has left the site.
				success: () =>
					launchesInPlace && canCelebrateLaunch( site.ID )
						? undefined
						: __( 'Your site has been launched; now you can share it with the world!' ),
				error: __( 'Failed to launch site.' ),
			}
		)
	);
	// Counts launches from any button for this site, as the Omnibar and a page can both show one.
	const isLaunching = useIsMutating( { mutationKey: siteLaunch.mutationKey } ) > 0;

	const [ isModalOpen, setIsModalOpen ] = useState( false );
	const [ isExperimentLoading, variant ] = useSiteLaunchGatingVariant();

	const launchUrl = useMemo( () => {
		if ( isSitePlanBigSkyTrial( site ) ) {
			return addQueryArgs( wpcomLink( '/setup/ai-site-builder/domains' ), {
				siteId: site.ID,
				source: 'general-settings',
				redirect: 'site-launch',
				new: site.name,
				search: 'yes',
			} );
		}

		return addQueryArgs( wpcomLink( '/setup/launch-site' ), {
			siteSlug: site.slug,
			new: site.name,
			back_to: backTo
				? dashboardLinkWithBackport( backTo )
				: redirectToDashboardLink( { supportBackport: true } ),
			...( flowDestination ? { redirect_to: dashboardLinkWithBackport( flowDestination ) } : {} ),
			...( hideFreePlan ? { hide_free_plan: 1 } : {} ),
			dashboard: getCurrentDashboard(),
		} );
	}, [ site, backTo, flowDestination, hideFreePlan ] );

	const track = () => {
		recordTracksEvent( 'calypso_dashboard_site_launch_button_click', { context: tracksContext } );
	};

	const redirectAfterLaunch = () => {
		if ( postLaunchUrl ) {
			browserLocation.assign( postLaunchUrl );
		}
	};

	const launchForModal = () => {
		track();
		launchMutation.mutate( undefined, {
			onError: onLaunchError,
			onSettled: () => setIsModalOpen( false ),
		} );
	};

	const baseResult = {
		isLoading: isDomainsLoading,
		isExperimentLoading,
		isDisabled,
		isBusy: isLaunching,
		modal: null as ReactElement | null,
	};

	if ( site.is_a4a_dev_site ) {
		if ( a4aLaunchUrl ) {
			return {
				...baseResult,
				isHidden: false,
				href: a4aLaunchUrl,
				onClick: track,
			};
		}

		if ( A4aLaunchModal ) {
			return {
				...baseResult,
				isHidden: false,
				onClick: () => setIsModalOpen( true ),
				modal: isModalOpen ? (
					<A4aLaunchModal
						isLaunching={ isLaunching }
						onClose={ () => setIsModalOpen( false ) }
						onLaunch={ launchForModal }
					/>
				) : null,
			};
		}

		return { ...baseResult, isHidden: true, onClick: () => {} };
	}

	if ( shouldImmediatelyLaunch ) {
		return {
			...baseResult,
			isHidden: false,
			onClick: () => {
				track();
				launchMutation.mutate( undefined, {
					onSuccess: () => redirectAfterLaunch(),
					onError: onLaunchError,
				} );
			},
		};
	}

	// Nothing is left to pick, so the site launches where the user is, and the site layout's
	// celebration modal opens as soon as the launch succeeds.
	if ( launchesInPlace ) {
		return {
			...baseResult,
			isHidden: false,
			onClick: () => {
				if ( isLaunching ) {
					return;
				}
				track();
				launchMutation.mutate( undefined, { onError: onLaunchError } );
			},
		};
	}

	// Site launch gating: 'semi_gated_site_launch' is the shipped default.
	// The other branches are scaffolding for future experiments; see
	// useSiteLaunchGatingVariant().
	switch ( variant ) {
		case 'semi_gated_site_launch':
		case null:
		default:
			return {
				...baseResult,
				isHidden: false,
				href: launchUrl,
				onClick: track,
			};
	}
}
