import { DotcomPlans } from '@automattic/api-core';
import { siteMediaStorageQuery, sitePlanBySlugQuery } from '@automattic/api-queries';
import { formatCurrency } from '@automattic/number-formatters';
import { useQuery } from '@tanstack/react-query';
import {
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
	Icon,
} from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { check, wordpress } from '@wordpress/icons';
import { addQueryArgs } from '@wordpress/url';
import { useId } from 'react';
import { useIntlLocale } from '../../../../app/locale';
import { getCurrentDashboard } from '../../../../app/routing';
import OverviewCard from '../../../../components/overview-card';
import { Text } from '../../../../components/text';
import { TextBlur } from '../../../../components/text-blur';
import UpsellCTAButton from '../../../../components/upsell-cta-button';
import { useDomainSuggestion } from '../../../../domains/domain-list/components/domain-upsell-card';
import { redirectToDashboardLink, wpcomLink } from '../../../../utils/link';
import { getSitePlanDisplayName } from '../../../../utils/site-plan';
import { usePlanLinkProps } from '../../../plan/components/plan-card';
import { formatStorage } from '../../../storage/utils';
import type { SiteOverviewUpsellsVariation } from '../../utils/experiments';
import type { Site } from '@automattic/api-core';

import './style.scss';

const UPSELL_ID = 'site-overview-plan-offer';

// The plans API gives Personal's price but not its storage.
const PERSONAL_STORAGE_BYTES = 6 * 1024 * 1024 * 1024;

/**
 * Personal's yearly price as a monthly one, such as "$4/mo, billed yearly". Empty while it loads,
 * or when the price can't be had. A first-year introductory price wins, as checkout charges it,
 * and the label says it's for the first year.
 */
function usePersonalMonthlyPriceLabel( site: Site ) {
	const { data: personal, isLoading } = useQuery( {
		...sitePlanBySlugQuery( site.ID, DotcomPlans.PERSONAL ),
		// A missing plan won't appear on a retry, and the price stays blurred while it retries.
		retry: false,
	} );

	if ( ! personal ) {
		return { isLoading, priceLabel: '' };
	}

	const firstYearPrice =
		personal.introductory_offer_interval_unit === 'year' &&
		personal.introductory_offer_interval_count === 1
			? personal.introductory_offer_raw_price_integer
			: undefined;

	const price = formatCurrency(
		( firstYearPrice ?? personal.raw_price_integer ) / 12,
		personal.currency_code,
		{ isSmallestUnit: true, stripZeros: true }
	);

	return {
		isLoading,
		priceLabel:
			firstYearPrice !== undefined
				? sprintf(
						/* translators: %s: a monthly price, such as "$4" */
						__( '%s/mo for the first year, billed yearly' ),
						price
					)
				: sprintf(
						/* translators: %s: a monthly price, such as "$4" */
						__( '%s/mo, billed yearly' ),
						price
					),
	};
}

function Feature( { children }: { children: React.ReactNode } ) {
	return (
		<HStack role="listitem" spacing={ 1 } justify="flex-start" alignment="center">
			<Icon className="dashboard-plan-offer-card__check" icon={ check } size={ 20 } />
			<Text lineHeight="16px" size={ 12 }>
				{ children }
			</Text>
		</HStack>
	);
}

/**
 * The Free site's Plan card in the `plan_offer` variation: it names Personal, what it adds,
 * including a domain of the site's own, and its price, and sends the user to checkout with
 * Personal in the cart.
 */
export default function PlanOfferCard( {
	site,
	variation,
}: {
	site: Site;
	variation: SiteOverviewUpsellsVariation< 'planOffer' >;
} ) {
	const locale = useIntlLocale();
	const { search, isLoading: isLoadingDomain, suggestedDomain } = useDomainSuggestion( site );
	const { data: mediaStorage } = useQuery( siteMediaStorageQuery( site.ID ) );
	const { isLoading: isLoadingPrice, priceLabel } = usePersonalMonthlyPriceLabel( site );
	const planLinkProps = usePlanLinkProps( site );
	const featuresLabelId = useId();

	const backUrl = redirectToDashboardLink( { supportBackport: true } );
	const checkoutUrl = addQueryArgs(
		wpcomLink( `/checkout/${ site.slug }/${ DotcomPlans.PERSONAL }` ),
		{
			cancel_to: backUrl,
			redirect_to: backUrl,
			dashboard: getCurrentDashboard(),
			ref: UPSELL_ID,
		}
	);

	let domainLabel: string = __( 'Your own domain' );
	if ( isLoadingDomain ) {
		domainLabel = search;
	} else if ( suggestedDomain ) {
		domainLabel = suggestedDomain.domain_name;
	}

	return (
		<OverviewCard
			title={ __( 'Plan' ) }
			icon={ wordpress }
			heading={ getSitePlanDisplayName( site ) }
			description={ __( 'Free forever' ) }
			{ ...planLinkProps }
			tracksId="site-overview-plan"
			tracksProperties={ { variation } }
			bottom={
				<VStack spacing={ 4 }>
					<VStack spacing={ 1.5 }>
						<Text
							id={ featuresLabelId }
							variant="muted"
							lineHeight="16px"
							size={ 11 }
							weight={ 500 }
							upperCase
						>
							{
								/* translators: Personal is a plan name. Introduces the list of what the plan adds to a Free site. */
								__( 'Personal adds' )
							}
						</Text>
						<VStack role="list" aria-labelledby={ featuresLabelId } spacing={ 1.5 }>
							<Feature>
								{ createInterpolateElement(
									/* translators: <domain />: a domain name, such as example.com, or "Your own domain" when there is no suggestion */
									__( '<domain />, free for the first year' ),
									{
										// Keep it mounted and blur it while it loads, to dodge a Google Translate DOM
										// crash (react/react#11538).
										domain: <TextBlur isBlurred={ isLoadingDomain }>{ domainLabel }</TextBlur>,
									}
								) }
							</Feature>
							<Feature>{ __( 'No ads on your site' ) }</Feature>
							<Feature>
								{ mediaStorage
									? sprintf(
											/* translators: %1$s: Personal's storage, such as "6 GB"; %2$s: the site's storage today, such as "1 GB" */
											__( '%1$s storage, up from %2$s' ),
											formatStorage( PERSONAL_STORAGE_BYTES, locale ),
											formatStorage( mediaStorage.max_storage_bytes, locale )
										)
									: sprintf(
											/* translators: %s: Personal's storage, such as "6 GB" */
											__( '%s storage' ),
											formatStorage( PERSONAL_STORAGE_BYTES, locale )
										) }
							</Feature>
						</VStack>
					</VStack>
					<HStack spacing={ 3 } justify="flex-start" wrap>
						<UpsellCTAButton
							__next40pxDefaultSize
							size="compact"
							variant="secondary"
							href={ checkoutUrl }
							upsellId={ UPSELL_ID }
							upsellFeatureId="plan"
							tracksProperties={ { variation } }
							text={ __( 'Get Personal' ) }
						/>
						<Text variant="muted" lineHeight="20px" size={ 13 }>
							<TextBlur isBlurred={ isLoadingPrice } length={ 18 }>
								{ priceLabel }
							</TextBlur>
						</Text>
					</HStack>
				</VStack>
			}
		/>
	);
}
