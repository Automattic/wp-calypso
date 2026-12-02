import { DomainSubtype } from '@automattic/api-core';
import { domainsQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import {
	__experimentalHeading as Heading,
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
	Icon,
} from '@wordpress/components';
import { __, isRTL } from '@wordpress/i18n';
import { chevronLeft, chevronRight, globe } from '@wordpress/icons';
import { useAnalytics } from '../../app/analytics';
import { Card, CardBody } from '../../components/card';
import Divider from '../../components/divider';
import OverviewCard from '../../components/overview-card';
import { Text } from '../../components/text';
import { TextBlur } from '../../components/text-blur';
import { Truncate } from '../../components/truncate';
import UpsellCTAButton from '../../components/upsell-cta-button';
import { DomainUpsellIllustraction } from '../domains/components/domain-upsell-card/upsell-illustration';
import { useDomainUpsell } from '../domains/components/domain-upsell-card/use-domain-upsell';
import type { SiteOverviewUpsellsVariation } from '../../utils/site-overview-upsells';
import type { Site } from '@automattic/api-core';

import './style.scss';

const UPSELL_ID = 'site-overview-domain-card';

function DomainOffer( {
	site,
	variation,
}: {
	site: Site;
	variation: SiteOverviewUpsellsVariation;
} ) {
	const { recordTracksEvent } = useAnalytics();
	const { search, isLoading, suggestedDomain, isSubmitting, chooseYourOwnUrl, handleUpsell } =
		useDomainUpsell( site, UPSELL_ID );

	// Keep the heading's text node mounted and vary only its text across loading, to dodge a
	// Google Translate DOM crash (react/react#11538).
	let domainLabel: string = __( 'Your own domain' );
	if ( isLoading ) {
		domainLabel = search;
	} else if ( suggestedDomain ) {
		domainLabel = suggestedDomain.domain_name;
	}

	return (
		<Card role="article" className="dashboard-overview-card">
			<CardBody>
				<a
					href={ chooseYourOwnUrl }
					className="dashboard-overview-card__link"
					onClick={ () =>
						recordTracksEvent( 'calypso_dashboard_upsell_click', {
							upsell_id: `${ UPSELL_ID }-search`,
							upsell_feature_id: 'domain',
							variation,
						} )
					}
				>
					<VStack
						spacing={ 4 }
						className="dashboard-overview-card__content site-overview-upsells__domain-summary"
					>
						<HStack justify="space-between">
							<HStack spacing={ 2 } alignment="center" expanded={ false }>
								<Icon className="dashboard-overview-card__icon" icon={ globe } />
								<Text
									className="dashboard-overview-card__title"
									variant="muted"
									lineHeight="16px"
									size={ 11 }
									weight={ 500 }
									upperCase
								>
									{ __( 'Domain' ) }
								</Text>
							</HStack>
							<Icon
								className="dashboard-overview-card__link-icon"
								icon={ isRTL() ? chevronLeft : chevronRight }
							/>
						</HStack>
						<VStack spacing={ 2 }>
							<Heading level={ 2 } size={ 20 } weight={ 500 }>
								<TextBlur isBlurred={ isLoading }>
									<Truncate tooltip={ domainLabel } numberOfLines={ 1 }>
										{ domainLabel }
									</Truncate>
								</TextBlur>
							</Heading>
							<Text variant="muted" lineHeight="16px" size={ 12 }>
								{ __( 'Free for one year with an annual plan.' ) }
							</Text>
						</VStack>
					</VStack>
				</a>
				<div className="site-overview-upsells__domain-action">
					<UpsellCTAButton
						__next40pxDefaultSize
						size="compact"
						variant="secondary"
						text={ __( 'Claim your free domain' ) }
						upsellId={ UPSELL_ID }
						upsellFeatureId="domain"
						tracksProperties={ { variation } }
						isBusy={ isSubmitting }
						onClick={ handleUpsell }
					/>
				</div>
				<Divider className="site-overview-upsells__divider" />
				<div className="site-overview-upsells__domain-illustration" aria-hidden="true">
					<DomainUpsellIllustraction
						domain={ suggestedDomain?.domain_name }
						search={ search }
						isLoading={ isLoading }
						showPageContent={ false }
					/>
				</div>
			</CardBody>
		</Card>
	);
}

/**
 * The Domain card in the `domain_card` variation. A Free site that already has a domain of its
 * own, bought without a plan, sees that domain instead of the offer.
 */
export default function DomainOfferCard( {
	site,
	variation,
}: {
	site: Site;
	variation: SiteOverviewUpsellsVariation;
} ) {
	const { data: customDomain, isLoading } = useQuery( {
		...domainsQuery(),
		select: ( domains ) =>
			domains.find(
				( domain ) =>
					domain.blog_id === site.ID && domain.subtype.id !== DomainSubtype.DEFAULT_ADDRESS
			) ?? null,
	} );

	if ( isLoading ) {
		return <OverviewCard title={ __( 'Domain' ) } icon={ globe } isLoading />;
	}

	if ( ! customDomain ) {
		return <DomainOffer site={ site } variation={ variation } />;
	}

	return (
		<OverviewCard
			title={ __( 'Domain' ) }
			icon={ globe }
			heading={ customDomain.domain }
			description={ __( 'Manage your domains.' ) }
			link={ `/sites/${ site.slug }/domains` }
			tracksId="site-overview-domain"
		/>
	);
}
