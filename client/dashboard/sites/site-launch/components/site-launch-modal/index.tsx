import { domainsQuery } from '@automattic/api-queries';
import { PreLaunchModal } from '@automattic/site-launch-modals';
import { useQuery } from '@tanstack/react-query';
import { useResizeObserver } from '@wordpress/compose';
import { lazy, Suspense, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { getAddSiteDomainUrl } from '../../../../utils/domain-url';
import { getSitePlanDisplayName } from '../../../../utils/site-plan';
import { getSiteDisplayUrl } from '../../../../utils/site-url';
import SitePreview from '../../../components/site-preview';
import type { Site } from '@automattic/api-core';

import './style.scss';

const CelebrationModal = lazy(
	() =>
		import(
			/* webpackChunkName: "async-load-site-launch-celebration-modal" */ '../celebration-modal'
		)
);

const PREVIEW_BASE_WIDTH = 1200;

export type CelebrationSite = Pick< Site, 'ID' | 'slug' | 'URL' > &
	Partial< Pick< Site, 'name' > > & {
		plan?: Pick< Required< Site >[ 'plan' ], 'is_free' | 'product_slug' >;
	};

interface CommonProps {
	isOpen: boolean;
	onClose: () => void;
}

interface CelebrationVariantProps extends CommonProps {
	variant: 'celebration';
	site: CelebrationSite;
	/**
	 * Whether the cached domain list is already current, as it is after a launch on this page,
	 * so the modal can open without refetching it first.
	 */
	hasCurrentDomains?: boolean;
}

interface PreLaunchVariantProps extends CommonProps {
	variant: 'pre-launch';
	site: Site;
	isLaunching: boolean;
	onLaunch: () => void;
}

type SiteLaunchModalProps = CelebrationVariantProps | PreLaunchVariantProps;

export default function SiteLaunchModal( props: SiteLaunchModalProps ) {
	const { isOpen, onClose } = props;
	const { recordTracksEvent } = useAnalytics();
	const {
		data: domains = [],
		isFetchedAfterMount: isDomainsDataReady,
		isSuccess: isDomainsDataCached,
	} = useQuery( {
		...domainsQuery(),
		enabled: isOpen,
		select: ( data ) => data.filter( ( domain ) => domain.blog_id === props.site.ID ),
	} );
	const [ previewResizeListener, { width: previewWidth, height: previewHeight } ] =
		useResizeObserver();
	const [ isPreviewLoaded, setIsPreviewLoaded ] = useState( false );

	if ( ! isOpen ) {
		return null;
	}

	// The celebration variant needs the domain list settled to decide upsell
	// content; the pre-launch variant is opened from the launch button, which
	// has already loaded the domains, so it can render with cached data.
	if (
		props.variant === 'celebration' &&
		! isDomainsDataReady &&
		! ( props.hasCurrentDomains && isDomainsDataCached )
	) {
		return null;
	}

	const customDomains = domains.filter( ( domain ) => domain.subscription_id !== null );
	const hasCustomDomain = customDomains.length > 0;

	const preview = props.site.URL ? (
		<div
			className={ `site-launch-modal__preview is-${ props.variant }` }
			data-preview-loaded={ isPreviewLoaded }
		>
			{ previewResizeListener }
			{ !! previewWidth && !! previewHeight && (
				<SitePreview
					url={ props.site.URL }
					scale={ previewWidth / PREVIEW_BASE_WIDTH }
					height={ previewHeight / ( previewWidth / PREVIEW_BASE_WIDTH ) }
					onLoad={ () => setIsPreviewLoaded( true ) }
				/>
			) }
		</div>
	) : null;

	if ( props.variant === 'pre-launch' ) {
		const { site, isLaunching, onLaunch } = props;
		const siteDomain = hasCustomDomain ? customDomains[ 0 ].domain : site.slug;
		const planName = site.plan?.product_name ?? getSitePlanDisplayName( site );

		return (
			<PreLaunchModal
				siteName={ site.name }
				siteDomain={ siteDomain }
				planName={ planName }
				isLaunching={ isLaunching }
				onLaunch={ onLaunch }
				onClose={ onClose }
				preview={ preview }
			/>
		);
	}

	const { site } = props;
	const isBilledMonthly = !! site.plan?.product_slug?.includes( 'monthly' );

	return (
		<Suspense fallback={ null }>
			<CelebrationModal
				siteName={ site.name }
				// The site's current address, not a custom domain that isn't primary yet, so that
				// everything the modal shows, copies and shares is the same.
				siteDomain={ site.URL ? getSiteDisplayUrl( site ) : site.slug }
				siteUrl={ site.URL }
				preview={ preview }
				hasCustomDomain={ hasCustomDomain }
				hasFreeDomainOffer={ ! site.plan?.is_free && ! isBilledMonthly }
				upsellHref={ getAddSiteDomainUrl( site.slug ) }
				onUpsellClick={ () =>
					recordTracksEvent( 'calypso_launchpad_celebration_modal_upsell_clicked', {
						product_slug: site?.plan?.product_slug,
					} )
				}
				onClose={ onClose }
			/>
		</Suspense>
	);
}
