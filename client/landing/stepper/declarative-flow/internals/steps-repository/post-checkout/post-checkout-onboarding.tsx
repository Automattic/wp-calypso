import { siteBySlugQuery } from '@automattic/api-queries';
import {
	FEATURE_BIG_SKY,
	isBusiness,
	isEcommerce,
	isPersonal,
	isPremium,
} from '@automattic/calypso-products';
import { SiteIntent } from '@automattic/data-stores/src/onboard';
import { ONBOARDING_FLOW, Step } from '@automattic/onboarding';
import { useQuery } from '@tanstack/react-query';
import { Button, __experimentalHStack as HStack } from '@wordpress/components';
import { useSelect, useDispatch } from '@wordpress/data';
import { sprintf } from '@wordpress/i18n';
import { useI18n } from '@wordpress/react-i18n';
import { useEffect, useState } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import Loading from 'calypso/components/loading';
import { WOO_HOSTING_SOLUTIONS_REF } from 'calypso/landing/stepper/constants';
import { useQuery as useUrlParams } from 'calypso/landing/stepper/hooks/use-query';
import { ONBOARD_STORE, SITE_STORE } from 'calypso/landing/stepper/stores';
import { waitForPluginsActive } from 'calypso/landing/stepper/utils/wait-for-plugins-active';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { useMarketplaceThemeProducts } from '../../../../hooks/use-marketplace-theme-products';
import { useSiteSlugParam } from '../../../../hooks/use-site-slug-param';
import { useSiteTransferStatusQuery } from '../../../../hooks/use-site-transfer-status-query';
import { useWaitForAtomic } from '../../../../hooks/use-wait-for-atomic';
import { shouldUseStepContainerV2 } from '../../../helpers/should-use-step-container-v2';
import { consumeTransferIntent, hasTransferIntent } from './transfer-intent';
import type { Step as StepType } from '../../types';
import type { OnboardSelect } from '@automattic/data-stores';

const usePluginByGoal = () => {
	const intent = useSelect(
		( select ) => ( select( ONBOARD_STORE ) as OnboardSelect ).getIntent(),
		[]
	);

	if ( intent === SiteIntent.CreateCourseGoal ) {
		return 'sensei-lms';
	}

	return null;
};

const PostCheckoutOnboarding: StepType< {
	submits: {
		siteId: number;
		siteSlug: string;
		postCheckoutBigSky?: boolean;
	};
	accepts: {
		// The site was created by checkout, which can't set the AI Launchpad option on it.
		enableAiLaunchpad?: boolean;
	};
} > = ( { flow, navigation, enableAiLaunchpad } ) => {
	const { __ } = useI18n();
	const { submit } = navigation;
	const { setPendingAction } = useDispatch( ONBOARD_STORE );

	const siteSlug = useSiteSlugParam() ?? '';
	const {
		data: site,
		isFetchedAfterMount: isSiteFetchedAfterMount,
		isError: isErrorSite,
	} = useQuery( {
		...siteBySlugQuery( siteSlug ),
		enabled: !! siteSlug,
	} );

	const showBigSkyChoice =
		!! site?.plan &&
		( isPersonal( site.plan ) ||
			isPremium( site.plan ) ||
			isBusiness( site.plan ) ||
			isEcommerce( site.plan ) ) &&
		site.plan.features?.active?.includes( FEATURE_BIG_SKY );

	const intent = useSelect(
		( select ) => ( select( ONBOARD_STORE ) as OnboardSelect ).getIntent(),
		[]
	);

	const goals = useSelect(
		( select ) => ( select( ONBOARD_STORE ) as OnboardSelect ).getGoals(),
		[]
	);

	const selectedDesign = useSelect(
		( select ) => ( select( ONBOARD_STORE ) as OnboardSelect ).getSelectedDesign(),
		[]
	);

	const planCartItem = useSelect(
		( select ) => ( select( ONBOARD_STORE ) as OnboardSelect ).getPlanCartItem(),
		[]
	);

	const isJetpackOrAtomic = !! site?.jetpack || !! site?.is_wpcom_atomic;

	const {
		isLoading: isLoadingMarketplaceThemeProducts,
		isError: isErrorMarketplaceThemeProducts,
		isMarketplaceThemeSubscribed,
		isExternallyManagedThemeAvailable,
	} = useMarketplaceThemeProducts( { siteId: site?.ID } );

	const {
		data: siteTransferStatusData,
		isLoading: isLoadingSiteTransferStatusData,
		isError: isErrorSiteTransferStatus,
	} = useSiteTransferStatusQuery( site?.ID );

	const { waitForInitiateTransfer, waitForTransfer, waitForFeature, waitForLatestSiteData } =
		useWaitForAtomic( { siteId: site?.ID } );

	const { setIntentOnSite, setGoalsOnSite, saveSiteSettings } = useDispatch( SITE_STORE );

	const waitForAtomic = async () => {
		await waitForTransfer();
		// An existing site handed over from another flow arrives with an empty store; don't let
		// that overwrite the intent and goals the site already has.
		if ( intent ) {
			await setIntentOnSite( siteSlug, intent );
		}
		if ( goals.length ) {
			await setGoalsOnSite( siteSlug, goals );
		}
		await waitForFeature();
		await waitForLatestSiteData();
	};

	const goalPlugin = usePluginByGoal();
	const hasPluginByGoal = !! goalPlugin;

	const urlParams = useUrlParams();
	const refParameter = urlParams.get( 'ref' );
	const transferIntent = urlParams.get( 'transfer_intent' );
	const [ isTransferConfirmed, setIsTransferConfirmed ] = useState( false );
	const [ isAwaitingTransferConfirmation, setIsAwaitingTransferConfirmation ] = useState( false );
	const isWooHostingSolutions = refParameter === WOO_HOSTING_SOLUTIONS_REF;

	// Prefer the cart item (what the user just bought — freshest signal during
	// post-checkout) over site.plan (which can be stale before the site's plan
	// assignment syncs).
	const effectivePlan = planCartItem ?? site?.plan;
	const isCommercePlan = !! effectivePlan && isEcommerce( effectivePlan );

	// Woo-hosting-solutions ref:
	// - Commerce plans: the backend auto-provisions the Atomic transfer and
	//   installs WooCommerce, so we skip frontend initiation and only wait for
	//   readiness below.
	// - Business plans: must initiate an Atomic transfer with WooCommerce so
	//   the plugin gets installed as part of the transfer.
	const shouldInitiateWooTransfer = isWooHostingSolutions && ! isCommercePlan;
	const pluginToInstall = shouldInitiateWooTransfer ? 'woocommerce' : goalPlugin;
	const shouldInstallPlugin = Boolean( pluginToInstall );

	/**
	 * If an externally managed theme is selected, we need to check the following:
	 * - Ensure the theme is available. If it's not, we do nothing, as the user may remove the theme product during checkout.
	 * - Verify that the site is atomic, as the theme should be installed on the user's site.
	 *
	 * The atomic transfer will be initiated immediately after the user purchases an externally managed theme.
	 * If it's not initiated, we need to trigger the atomic transfer manually.
	 *
	 * Note that an externally managed theme is only available when both of the following conditions are met:
	 * - The site must be subscribed to the theme.
	 * - The site must be eligible for managed external themes.
	 */
	const hasExternalTheme =
		selectedDesign?.is_externally_managed &&
		isMarketplaceThemeSubscribed &&
		isExternallyManagedThemeAvailable;

	const hasError = isErrorSite || isErrorMarketplaceThemeProducts || isErrorSiteTransferStatus;

	useEffect( () => {
		if ( ! hasError ) {
			return;
		}
		recordTracksEvent( 'calypso_onboarding_post_checkout_setup_error', {
			flow,
			error_site: isErrorSite,
			error_marketplace_theme_products: isErrorMarketplaceThemeProducts,
			error_site_transfer_status: isErrorSiteTransferStatus,
		} );
	}, [ hasError, flow, isErrorSite, isErrorMarketplaceThemeProducts, isErrorSiteTransferStatus ] );

	useEffect( () => {
		if (
			hasError ||
			! site ||
			! siteSlug ||
			// The site can come from the persisted query cache with its pre-purchase plan, which
			// would hide the chooser, so wait for a fetch made after checkout.
			! isSiteFetchedAfterMount ||
			isLoadingMarketplaceThemeProducts ||
			isLoadingSiteTransferStatusData
		) {
			return;
		}

		// Starting a transfer changes the site's hosting, and what asks for one here can come from
		// the URL or from an earlier run left in the store. Without proof that this tab came from
		// our own checkout, the customer confirms it first.
		const needsNewTransfer =
			! isJetpackOrAtomic &&
			! siteTransferStatusData?.isTransferring &&
			( hasExternalTheme || shouldInstallPlugin );
		if ( needsNewTransfer && ! isTransferConfirmed && ! hasTransferIntent( transferIntent ) ) {
			setIsAwaitingTransferConfirmation( true );
			return;
		}
		setIsAwaitingTransferConfirmation( false );

		setPendingAction( async () => {
			const providedDependencies = {
				siteSlug,
				hasExternalTheme,
				hasPluginByGoal,
			};

			if ( ! isJetpackOrAtomic ) {
				if ( siteTransferStatusData?.isTransferring ) {
					await waitForAtomic();
				} else if ( hasExternalTheme || shouldInstallPlugin ) {
					consumeTransferIntent( transferIntent );
					await waitForInitiateTransfer( pluginToInstall );
					await waitForAtomic();
				}
			}

			// After any transfer, so the option lands on the site the user ends up with.
			if ( enableAiLaunchpad ) {
				await saveSiteSettings( site.ID, { wpcom_ai_launchpad_enabled: true } );
			}

			// Poll for the Woo ref regardless of the atomic path above — the
			// site may already be Atomic when this effect mounts while
			// WooCommerce is still finishing installation. This covers both the
			// Commerce plan (backend auto-install) and the Business plan (install
			// via the transfer initiated above).
			if ( isWooHostingSolutions ) {
				await waitForPluginsActive( site.ID, [ 'woocommerce' ] );
			} else if ( isCommercePlan && showBigSkyChoice && flow === ONBOARDING_FLOW ) {
				// A Commerce site headed for the onboarding setup chooser waits too, so neither
				// builder opens on a half-made store. A store still not ready after the wait skips
				// the chooser instead of failing a paid checkout.
				try {
					await waitForPluginsActive( site.ID, [ 'woocommerce' ] );
				} catch {
					recordTracksEvent( 'calypso_onboarding_post_checkout_setup_error', {
						flow,
						error_woocommerce_timeout: true,
					} );
					return providedDependencies;
				}
			}

			return {
				...providedDependencies,
				...( showBigSkyChoice ? { postCheckoutBigSky: true } : {} ),
			};
		} );

		submit?.( {
			siteId: site.ID,
			siteSlug,
		} );
	}, [
		hasError,
		site,
		siteSlug,
		isSiteFetchedAfterMount,
		isLoadingMarketplaceThemeProducts,
		isLoadingSiteTransferStatusData,
		isJetpackOrAtomic,
		siteTransferStatusData,
		selectedDesign,
		isMarketplaceThemeSubscribed,
		isExternallyManagedThemeAvailable,
		shouldInstallPlugin,
		enableAiLaunchpad,
		transferIntent,
		isTransferConfirmed,
	] );

	if ( hasError ) {
		const heading = __( "We've hit a snag" );
		const body = __(
			'Something went wrong while setting up your site. Please try refreshing the page, or contact support if the problem persists.'
		);

		if ( shouldUseStepContainerV2( flow ) ) {
			return (
				<Step.CenteredColumnLayout
					columnWidth={ 8 }
					topBar={ <Step.TopBar /> }
					heading={ <Step.Heading text={ heading } /> }
				>
					{ body }
				</Step.CenteredColumnLayout>
			);
		}

		return <Loading className="wpcom-loading__boot" title={ heading } subtitle={ body } />;
	}

	if ( isAwaitingTransferConfirmation ) {
		const heading = __( 'Finish setting up your site?' );
		const siteName = site?.name || siteSlug;
		const subText = siteName
			? sprintf(
					/* translators: %s is the name of the site, e.g. "My Blog" */
					__(
						'This moves %s to our hosting infrastructure so we can install what it needs. It takes a few minutes.'
					),
					siteName
				)
			: __(
					'This moves your site to our hosting infrastructure so we can install what it needs. It takes a few minutes.'
				);

		return (
			<>
				<DocumentHead title={ heading } />
				<Step.CenteredColumnLayout
					columnWidth={ 6 }
					topBar={ <Step.TopBar /> }
					heading={ <Step.Heading text={ heading } subText={ subText } /> }
				>
					<HStack justify="center">
						<Button
							__next40pxDefaultSize
							variant="primary"
							onClick={ () => setIsTransferConfirmed( true ) }
						>
							{ __( 'Continue' ) }
						</Button>
					</HStack>
				</Step.CenteredColumnLayout>
			</>
		);
	}

	if ( shouldUseStepContainerV2( flow ) ) {
		return <Step.Loading />;
	}

	return <Loading className="wpcom-loading__boot" />;
};

export default PostCheckoutOnboarding;
