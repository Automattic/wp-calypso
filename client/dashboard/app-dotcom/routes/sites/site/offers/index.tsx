import { siteBySlugQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { __experimentalVStack as VStack } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import { FrustrationEntry } from '../../../../../frustration-led/components/frustration-entry';
import { useIsFrustrationLed } from '../../../../../frustration-led/store';
import { OfferBanner } from '../../../../../offers/components/offer-banner';
import { OfferCard } from '../../../../../offers/components/offer-card';
import { getSiteOffers } from '../../../../../offers/site-offers';
import { getSiteDisplayName } from '../../../../../utils/site-name';
import { getSitePlanDisplayName } from '../../../../../utils/site-plan';

import './style.scss';

/**
 * Offers for one site, picked from its plan: a free site is shown the free trial, a paid site
 * upgrades and add-ons. Every call to action goes to this site's own checkout.
 */
function SiteOffers( { siteSlug }: { siteSlug: string } ) {
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );
	const isFrustrationLed = useIsFrustrationLed();
	const { featuredOfferId, groups } = getSiteOffers( site );
	const offerSite = {
		name: getSiteDisplayName( site ),
		url: site.slug,
		planName: getSitePlanDisplayName( site ),
	};

	return (
		<PageLayout
			header={
				<PageHeader
					title={ __( 'Offers' ) }
					/* translators: %s is the name of a site */
					description={ sprintf( __( 'Picked for %s.' ), getSiteDisplayName( site ) ) }
				/>
			}
		>
			<VStack spacing={ 8 }>
				{ /* Frustration-led prototype: start from what is in the way, before any discount. */ }
				{ isFrustrationLed && <FrustrationEntry site={ site } /> }
				<OfferBanner offerId={ featuredOfferId } siteSlug={ siteSlug } site={ offerSite } />
				{ groups.map( ( group ) => (
					<section key={ group.title } className="dashboard-site-offers__group">
						<h2>{ group.title }</h2>
						<div className="dashboard-site-offers__grid">
							{ group.offerIds.map( ( offerId ) => (
								<OfferCard
									key={ offerId }
									offerId={ offerId }
									siteSlug={ siteSlug }
									site={ offerSite }
								/>
							) ) }
						</div>
					</section>
				) ) }
			</VStack>
		</PageLayout>
	);
}

export default SiteOffers;
