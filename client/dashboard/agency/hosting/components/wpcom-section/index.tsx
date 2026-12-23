import { formatCurrency, formatNumber } from '@automattic/number-formatters';
import {
	Button,
	__experimentalHeading as Heading,
	__experimentalNumberControl as NumberControl,
	__experimentalText as Text,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { check } from '@wordpress/icons';
import { Badge, Stack } from '@wordpress/ui';
import { useCallback, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { useLocale } from '../../../../app/locale';
import { Callout } from '../../../../components/callout';
import { Card, CardBody, CardDivider } from '../../../../components/card';
import Divider from '../../../../components/divider';
import { TextBlur } from '../../../../components/text-blur';
import { DomainUpsellIllustraction } from '../../../../domains/domain-list/components/domain-upsell-card/upsell-illustration';
import { formatDate } from '../../../../utils/datetime';
import { ApprovalGate, useIsApprovalGated } from '../../../approval/components/approval-gate';
import { useRecordViewOnce } from '../../../hooks/use-record-view-once';
import { DevSiteConfigurationModal } from '../../../licenses/components/site-configuration-modal';
import { MAX_CART_ITEM_QUANTITY } from '../../../products/hooks/use-shopping-cart';
import { getCartActionLabel } from '../../../products/utils/product-copy';
import {
	getWpcomPlanPrice,
	getWpcomTierPrices,
	getWpcomTierRanges,
	hasWpcomVolumeTiers,
} from '../../../products/utils/product-pricing';
import { getTermPrice } from '../../../term-pricing/utils';
import { useSessionState } from '../../hooks/use-session-state';
import { WPCOM_BUSINESS_PLAN_SLUG } from '../../utils/wpcom-hosting';
import { getWpcomPlanCopy } from '../../utils/wpcom-plans';
import { CheckGrid, HostingFeatures, Testimonials } from '../content-sections';
import OptionCards from '../option-cards';
import SelectedPlanCard from '../selected-plan-card';
import StepHeading from '../step-heading';
import WpcomTierTable from '../wpcom-tier-table';
import type { WpcomTierPrice } from '../../../products/utils/product-pricing';
import type { TermPricing } from '../../../term-pricing/hooks/use-term-pricing';
import type { AgencyProduct, AgencyProductPromotion } from '@automattic/api-core';

const FREE_DEV_LICENSES = 5;

interface WpcomSectionProps {
	/** The WordPress.com plans in the catalog, cheapest first; at least one. */
	plans: AgencyProduct[];
	term: TermPricing;
	isReferralMode: boolean;
	/** The Business sites the agency pays for; they raise the volume tier. */
	ownedSites: number;
	isOwnedSitesReady: boolean;
	isAgencyApproved: boolean;
	availableDevSites?: number;
	/** How many sites of a plan the cart holds, if any. */
	getCartQuantity: ( plan: AgencyProduct ) => number | undefined;
	onAddToCart: ( plan: AgencyProduct, quantity: number ) => void;
	onOpenCart: () => void;
}

// The next cheaper tier above the current total, if any.
function getNextTier(
	tiers: WpcomTierPrice[],
	totalSites: number,
	currentPricePerUnit: number
): WpcomTierPrice | undefined {
	return tiers.find(
		( tier ) => tier.units > totalSites && tier.pricePerUnit < currentPricePerUnit
	);
}

function PromotionFootnote( {
	promotion,
	term,
	isReferralMode,
}: {
	promotion: AgencyProductPromotion;
	term: TermPricing;
	isReferralMode: boolean;
} ) {
	const locale = useLocale();
	const { recordTracksEvent } = useAnalytics();
	const purchaseMode = isReferralMode ? 'referral' : 'regular';
	useRecordViewOnce(
		`wpcom-promotion:${ term }:${ purchaseMode }`,
		useCallback(
			() =>
				recordTracksEvent( 'calypso_a4a_marketplace_hosting_wpcom_promotion_view', {
					discount: promotion.discount,
					term,
					purchase_mode: purchaseMode,
				} ),
			[ recordTracksEvent, promotion.discount, term, purchaseMode ]
		)
	);
	return (
		<Text variant="muted" size={ 12 }>
			{ sprintf(
				/* translators: %1$d is the promotion's discount percentage, %2$s the day it ends, e.g. "Dec 4". */
				__( '*Includes %1$d%% off for a limited time. Ends %2$s.' ),
				promotion.discount,
				formatDate( new Date( promotion.ends_at ), locale, { month: 'short', day: 'numeric' } )
			) }
		</Text>
	);
}

/** A per-site price, read per month. The spans keep Google Translate from crashing on sibling text nodes. */
function UnitPrice( {
	amount,
	currency,
	term,
}: {
	amount: number;
	currency: string;
	term: TermPricing;
} ) {
	return (
		<Text weight={ 600 }>
			<span>{ formatCurrency( term === 'yearly' ? amount / 12 : amount, currency ) }</span>
			<Text as="span" variant="muted">
				{ __( '/site per month' ) }
			</Text>
		</Text>
	);
}

function DevSitesCallout( {
	availableDevSites,
	isAgencyApproved,
}: Pick< WpcomSectionProps, 'availableDevSites' | 'isAgencyApproved' > ) {
	const { recordTracksEvent } = useAnalytics();
	const [ isConfiguringSite, setIsConfiguringSite ] = useState( false );
	const isGated = useIsApprovalGated();
	const [ isGateOpen, setIsGateOpen ] = useState( false );

	return (
		<>
			{ isGateOpen && <ApprovalGate kind="dev-site" onClose={ () => setIsGateOpen( false ) } /> }
			{ isConfiguringSite && (
				<DevSiteConfigurationModal closeModal={ () => setIsConfiguringSite( false ) } />
			) }
			<Callout
				title={ __( 'Not ready to launch yet? Start building for free' ) }
				titleAs="h3"
				description={
					<Text variant="muted">
						{ sprintf(
							/* translators: %1$d is the number of free development licenses, %2$d how many are still available. */
							__(
								'Create up to %1$d WordPress.com development sites and only pay when you launch. %2$d of %1$d available.'
							),
							FREE_DEV_LICENSES,
							availableDevSites ?? 0
						) }
					</Text>
				}
				image={
					<DomainUpsellIllustraction
						title={ __( 'Development site' ) }
						domain="yourclient.wpcomstaging.com"
						search="yourclient"
					/>
				}
				imageVariant="full-bleed"
				actions={
					<Button
						variant="secondary"
						size="compact"
						disabled={ ! isGated && ( ! availableDevSites || ! isAgencyApproved ) }
						onClick={ () => {
							if ( isGated ) {
								setIsGateOpen( true );
								return;
							}
							recordTracksEvent( 'calypso_a4a_hosting_page_create_wpcom_dev_site_click' );
							setIsConfiguringSite( true );
						} }
					>
						{ __( 'Create a development site' ) }
					</Button>
				}
			/>
		</>
	);
}

export default function WpcomSection( {
	plans,
	term,
	isReferralMode,
	ownedSites: ownedBusinessSites,
	isOwnedSitesReady,
	isAgencyApproved,
	availableDevSites,
	getCartQuantity,
	onAddToCart,
	onOpenCart,
}: WpcomSectionProps ) {
	const { recordTracksEvent } = useAnalytics();
	const defaultPlan =
		plans.find( ( candidate ) => candidate.slug === WPCOM_BUSINESS_PLAN_SLUG ) ?? plans[ 0 ];
	const [ storedPlanSlug, setStoredPlanSlug ] = useSessionState( 'wpcom-plan', defaultPlan.slug );
	const plan = plans.find( ( candidate ) => candidate.slug === storedPlanSlug ) ?? defaultPlan;
	const hasPlanChoice = plans.length > 1;
	const selectPlan = ( slug: string ) => {
		recordTracksEvent( 'calypso_a4a_marketplace_hosting_wpcom_select_plan', { slug } );
		setStoredPlanSlug( slug );
	};
	const [ persistedQuantity, setQuantity ] = useSessionState(
		'wpcom-quantity',
		1,
		( stored ) => parseInt( stored, 10 ) || 1
	);
	const quantity = isReferralMode ? 1 : persistedQuantity;

	// Only the plan with volume tiers prices by what the agency owns; the others
	// cost the same for every site and need not wait for the licenses.
	const hasVolumeTiers = hasWpcomVolumeTiers( plan );
	const ownedSites = hasVolumeTiers ? ownedBusinessSites : 0;
	const isPriceReady = ! hasVolumeTiers || isOwnedSitesReady;
	const cartQuantity = getCartQuantity( plan );
	const hasOtherPlanInCart = plans.some(
		( candidate ) => candidate.slug !== plan.slug && !! getCartQuantity( candidate )
	);
	const planCopy = getWpcomPlanCopy( plan );

	const pricing = getWpcomPlanPrice( plan, quantity, term, ownedSites );
	const termPrice = getTermPrice(
		pricing.discountedCost,
		plan.currency,
		term,
		pricing.billingTerm
	);
	const savedAmount = formatCurrency( pricing.actualCost - pricing.discountedCost, plan.currency );
	const { promotion } = pricing;
	const getSaveNote = () => {
		if ( promotion ) {
			return term === 'monthly'
				? sprintf(
						/* translators: %s is the amount saved, e.g. "US$300.00". The asterisk marks a limited time offer. */
						__( 'Save %s* · billed monthly' ),
						savedAmount
					)
				: sprintf(
						/* translators: %s is the amount saved, e.g. "US$300.00". The asterisk marks a limited time offer. */
						__( 'Save %s*' ),
						savedAmount
					);
		}
		return term === 'monthly'
			? sprintf(
					/* translators: %s is the amount saved, e.g. "US$300.00". */
					__( 'Save %s · billed monthly' ),
					savedAmount
				)
			: sprintf(
					/* translators: %s is the amount saved, e.g. "US$300.00". */
					__( 'Save %s' ),
					savedAmount
				);
	};
	const saveNote = getSaveNote();
	// Per-site prices read per month too.
	const getMonthlyUnitPrice = ( amount: number ) =>
		formatCurrency( term === 'yearly' ? amount / 12 : amount, plan.currency );

	const allTiers = getWpcomTierPrices( plan, term );
	// The table counts total sites, owned ones included: ranges the agency has
	// already passed are left out, and a range it is inside starts at its next site.
	const tierRanges = getWpcomTierRanges( allTiers )
		.filter( ( range ) => range.lastUnits === undefined || range.lastUnits > ownedSites )
		.map( ( range ) => ( { ...range, units: Math.max( range.units, ownedSites + 1 ) } ) );
	// One range is no choice: every site left to buy costs the same.
	const showTierPicker = hasVolumeTiers && ! isReferralMode && tierRanges.length > 1;
	const totalSites = quantity + ownedSites;
	const selectedTierRange = [ ...tierRanges ]
		.reverse()
		.find( ( range ) => range.units <= totalSites );
	const selectTier = ( units: number ) => setQuantity( units - ownedSites );
	const nextTier = getNextTier( allTiers, quantity + ownedSites, pricing.pricePerUnit );

	// With a single plan the name adds nothing, so the heading keeps the old wording.
	const siteCountName = hasPlanChoice ? plan.name : 'WordPress.com';
	const siteCountLabel =
		ownedSites > 0
			? sprintf(
					/* translators: %1$d is the number of new sites, %2$s the plan name, e.g. "WordPress.com Business". */
					_n( '%1$d new %2$s site', '%1$d new %2$s sites', quantity ),
					quantity,
					siteCountName
				)
			: sprintf(
					/* translators: %1$d is the number of sites, %2$s the plan name, e.g. "WordPress.com Business". */
					_n( '%1$d %2$s site', '%1$d %2$s sites', quantity ),
					quantity,
					siteCountName
				);

	const isInCart = cartQuantity === quantity;
	const getCtaLabel = () => {
		if ( isInCart ) {
			return getCartActionLabel( isReferralMode, true, true );
		}
		if ( isReferralMode ) {
			return __( 'Add to referral' );
		}
		if ( cartQuantity ) {
			return sprintf(
				/* translators: %d is the number of WordPress.com sites. */
				_n( 'Update cart to %d site', 'Update cart to %d sites', quantity ),
				quantity
			);
		}
		if ( hasOtherPlanInCart ) {
			return sprintf(
				/* translators: %1$d is the number of sites, %2$s the plan name, e.g. Personal. */
				_n( 'Update cart to %1$d %2$s site', 'Update cart to %1$d %2$s sites', quantity ),
				quantity,
				planCopy.label
			);
		}
		return sprintf(
			/* translators: %d is the number of WordPress.com sites. */
			_n( 'Add %d site to cart', 'Add %d sites to cart', quantity ),
			quantity
		);
	};

	const getQuantityHeading = () => {
		if ( isReferralMode ) {
			return __( 'Refer WordPress.com hosting' );
		}
		return ownedSites > 0
			? __( 'How many more sites do you need?' )
			: __( 'How many sites do you need?' );
	};

	const getNudge = () => {
		if ( ! hasVolumeTiers ) {
			return __( 'Same price for every site. Volume pricing is on Business.' );
		}
		if ( nextTier ) {
			return sprintf(
				/* translators: %1$d is the number of sites to add, %2$d the discount percentage. */
				_n(
					'Add %1$d more site to unlock %2$d%% off.',
					'Add %1$d more sites to unlock %2$d%% off.',
					nextTier.units - quantity - ownedSites
				),
				nextTier.units - quantity - ownedSites,
				nextTier.discountPercentage
			);
		}
		if ( pricing.discountPercentage > 0 ) {
			return sprintf(
				/* translators: %d is the discount percentage. */
				__( 'You’ve unlocked the maximum %d%% discount.' ),
				pricing.discountPercentage
			);
		}
		return null;
	};
	const nudge = getNudge();

	const planOptions = plans.map( ( candidate ) => {
		const copy = getWpcomPlanCopy( candidate );
		return {
			value: candidate.slug,
			label: copy.label,
			description: copy.description,
		};
	} );

	return (
		<div className="dashboard-marketplace-hosting__layout has-buy-bar">
			<Stack direction="column" gap="lg" className="dashboard-marketplace-hosting__layout-steps">
				<Card>
					<CardBody>
						<VStack spacing={ 5 }>
							{ hasPlanChoice && (
								<Stack direction="column" gap="lg">
									<StepHeading step={ 1 }>{ __( 'Choose a plan' ) }</StepHeading>
									<OptionCards
										label={ __( 'Plan' ) }
										options={ planOptions }
										selected={ plan.slug }
										onSelect={ selectPlan }
									/>
								</Stack>
							) }
							<Stack direction="column" gap="md">
								<Stack gap="sm" align="center" justify="space-between" wrap="wrap">
									<StepHeading step={ hasPlanChoice ? 2 : 1 }>{ getQuantityHeading() }</StepHeading>
									{ ! isReferralMode && ownedSites > 0 && (
										<Badge>
											{ sprintf(
												/* translators: %d is the number of WordPress.com sites the agency owns. */
												_n( 'You own %d site', 'You own %d sites', ownedSites ),
												ownedSites
											) }
										</Badge>
									) }
								</Stack>
								{ isReferralMode && (
									<Text variant="muted">
										{ __(
											'Refer a single site to your client. They’re billed directly at the standard rate, and you earn commission on every payment, paid out quarterly.'
										) }
									</Text>
								) }
								{ ! isReferralMode && (
									<Stack direction="column" gap="lg">
										<Stack gap="lg" align="flex-start" justify="flex-start" wrap="wrap">
											<div className="dashboard-marketplace-hosting__stepper">
												<NumberControl
													__next40pxDefaultSize
													label={ __( 'Number of sites' ) }
													hideLabelFromVision
													min={ 1 }
													max={ MAX_CART_ITEM_QUANTITY }
													spinControls="custom"
													value={ String( quantity ) }
													onChange={ ( value ) =>
														setQuantity(
															Math.min(
																MAX_CART_ITEM_QUANTITY,
																Math.max( 1, parseInt( String( value ), 10 ) || 1 )
															)
														)
													}
												/>
											</div>
											<Stack
												direction="column"
												gap="xs"
												align="flex-start"
												className={
													hasVolumeTiers
														? 'dashboard-marketplace-hosting__unit-price-with-discount'
														: undefined
												}
											>
												<UnitPrice
													amount={ pricing.pricePerUnit }
													currency={ plan.currency }
													term={ term }
												/>
												{ pricing.discountPercentage > 0 && (
													<Stack gap="sm" align="center" justify="flex-start">
														<Text variant="muted">
															<s>{ getMonthlyUnitPrice( pricing.basePricePerUnit ) }</s>
														</Text>
														<Badge intent="stable">
															{ sprintf(
																/* translators: %d is the discount percentage. */
																__( '%d%% off' ),
																pricing.discountPercentage
															) }
														</Badge>
													</Stack>
												) }
											</Stack>
										</Stack>
										{ nudge && <Text variant="muted">{ nudge }</Text> }
										{ showTierPicker && (
											<WpcomTierTable
												ranges={ tierRanges }
												selectedUnits={ selectedTierRange?.units }
												currency={ plan.currency }
												term={ term }
												onSelect={ selectTier }
											/>
										) }
									</Stack>
								) }
							</Stack>
							{ planCopy.features.length > 0 && (
								<>
									<CardDivider />
									<Stack direction="column" gap="md">
										<Heading level={ 4 } size={ 13 }>
											{ __( 'What’s included with each site' ) }
										</Heading>
										<CheckGrid columns={ 3 } items={ planCopy.features } />
									</Stack>
								</>
							) }
						</VStack>
					</CardBody>
				</Card>
				{ /* Free development sites launch on the Business plan only. */ }
				{ plan.slug === WPCOM_BUSINESS_PLAN_SLUG && (
					<DevSitesCallout
						availableDevSites={ availableDevSites }
						isAgencyApproved={ isAgencyApproved }
					/>
				) }
			</Stack>
			<Stack direction="column" gap="2xl" className="dashboard-marketplace-hosting__layout-more">
				<Divider style={ { color: 'var(--dashboard-overview__divider-color)' } } />
				<HostingFeatures brand="wpcom" showFreeDomain={ term !== 'monthly' } />
				<Testimonials brand="wpcom" />
			</Stack>
			<div className="dashboard-marketplace-hosting__rail">
				<SelectedPlanCard
					label={ siteCountLabel }
					price={
						<Text size={ 24 } weight={ 600 } className="dashboard-marketplace-hosting__rail-price">
							<TextBlur isBlurred={ ! isPriceReady } length={ 9 }>
								{ termPrice.price }
							</TextBlur>
							<Text as="span" variant="muted" size={ 13 } weight={ 400 }>
								{ __( '/month' ) }
							</Text>
						</Text>
					}
					compactPrice={ isPriceReady ? termPrice.price : undefined }
					notes={
						isPriceReady && (
							<Stack direction="column" gap="xs">
								{ termPrice.billed && <Text variant="muted">{ termPrice.billed }</Text> }
								{ pricing.discountPercentage > 0 && (
									<Text variant="muted">
										<s>{ formatCurrency( pricing.actualCost, plan.currency ) }</s>
										<span>{ ' · ' + saveNote }</span>
									</Text>
								) }
								{ pricing.discountPercentage > 0 && ownedSites > 0 && (
									<Text variant="muted">
										{ sprintf(
											/* translators: %1$d is the discount percentage, %2$s the total number of sites. */
											_n(
												'%1$d%% off at %2$s total site.',
												'%1$d%% off at %2$s total sites.',
												ownedSites + quantity
											),
											pricing.discountPercentage,
											formatNumber( ownedSites + quantity )
										) +
											' ' +
											sprintf(
												/* translators: %s is the number of sites the agency already owns. */
												_n(
													'Your %s existing site counts.',
													'Your %s existing sites count.',
													ownedSites
												),
												formatNumber( ownedSites )
											) }
									</Text>
								) }
							</Stack>
						)
					}
					action={
						<Button
							variant={ isInCart ? 'secondary' : 'primary' }
							__next40pxDefaultSize
							icon={ isInCart ? check : undefined }
							disabled={ ! isPriceReady }
							onClick={ () => {
								if ( isInCart ) {
									recordTracksEvent( 'calypso_a4a_marketplace_hosting_view_cart_click', {
										host: 'wpcom',
									} );
									onOpenCart();
									return;
								}
								onAddToCart( plan, quantity );
							} }
						>
							{ getCtaLabel() }
						</Button>
					}
					assurance={
						isReferralMode
							? __( 'Commission on every payment your client makes, paid out quarterly.' )
							: __( 'Cancel anytime.' )
					}
					footnote={
						promotion && isPriceReady ? (
							<PromotionFootnote
								promotion={ promotion }
								term={ term }
								isReferralMode={ isReferralMode }
							/>
						) : undefined
					}
				/>
			</div>
		</div>
	);
}
