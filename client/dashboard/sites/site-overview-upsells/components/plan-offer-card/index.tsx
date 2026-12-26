import { DotcomPlans } from '@automattic/api-core';
import {
	siteMediaStorageQuery,
	sitePlanBySlugQuery,
	sitePurchasesQuery,
} from '@automattic/api-queries';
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
import { SeeAllPurchasesLink, usePlanLinkProps } from '../../../plan/components/plan-card';
import { formatStorage } from '../../../storage/utils';
import type { SiteOverviewUpsellsVariation } from '../../utils/experiments';
import type { Site } from '@automattic/api-core';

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
			<Icon
				icon={ check }
				size={ 20 }
				style={ { flexShrink: 0, color: 'var( --dashboard__foreground-color-success )' } }
			/>
			<Text lineHeight="16px" size={ 12 }>
				{ children }
			</Text>
		</HStack>
	);
}

/**
 * The Free site's Plan card in the `plan_offer` variation: it names Personal, what it adds,
 * including a domain of the site's own, and its price, and sends the user to checkout with
 * Personal, and the domain it names, in the cart.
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
	// A plan doesn't make a premium domain free for the first year.
	const freeDomain = suggestedDomain?.is_premium ? undefined : suggestedDomain;
	const { data: purchases } = useQuery( sitePurchasesQuery( site.ID ) );
	const { data: mediaStorage } = useQuery( siteMediaStorageQuery( site.ID ) );
	// A Free site with a storage add-on can already have more than Personal includes.
	const addsStorage = ! mediaStorage || mediaStorage.max_storage_bytes < PERSONAL_STORAGE_BYTES;
	const { isLoading: isLoadingPrice, priceLabel } = usePersonalMonthlyPriceLabel( site );
	const planLinkProps = usePlanLinkProps( site );
	const featuresLabelId = useId();

	const backUrl = redirectToDashboardLink( { supportBackport: true } );
	// Checkout takes a comma-separated list of products, each with an optional `:domain`.
	const domainProduct = freeDomain
		? `,${ freeDomain.product_slug }:${ freeDomain.domain_name }`
		: '';
	const checkoutUrl = addQueryArgs(
		wpcomLink( `/checkout/${ site.slug }/${ DotcomPlans.PERSONAL }${ domainProduct }` ),
		{
			cancel_to: backUrl,
			redirect_to: backUrl,
			dashboard: getCurrentDashboard(),
			ref: UPSELL_ID,
		}
	);

	const domainLine =
		isLoadingDomain || freeDomain
			? /* translators: <domain />: a domain name, such as example.com */
				__( '<domain />, free for the first year' )
			: __( '<domain>Your own domain</domain>, free for the first year' );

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
								{ createInterpolateElement( domainLine, {
									// Keep it mounted and blur it while it loads, to dodge a Google Translate DOM
									// crash (react/react#11538).
									domain: (
										<TextBlur isBlurred={ isLoadingDomain }>
											{ freeDomain?.domain_name ?? ( isLoadingDomain ? search : undefined ) }
										</TextBlur>
									),
								} ) }
							</Feature>
							<Feature>{ __( 'No ads on your site' ) }</Feature>
							{ addsStorage && (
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
							) }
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
					{ !! purchases?.length && <SeeAllPurchasesLink site={ site } /> }
				</VStack>
			}
		/>
	);
}
