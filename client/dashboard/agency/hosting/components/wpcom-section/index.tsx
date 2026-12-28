import { formatCurrency, formatNumber } from '@automattic/number-formatters';
import {
	Button,
	__experimentalHeading as Heading,
	__experimentalNumberControl as NumberControl,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { check } from '@wordpress/icons';
import { Badge, Stack } from '@wordpress/ui';
import clsx from 'clsx';
import { useCallback, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { useLocale } from '../../../../app/locale';
import { Callout } from '../../../../components/callout';
import { Card, CardBody, CardDivider } from '../../../../components/card';
import Divider from '../../../../components/divider';
import { Text } from '../../../../components/text';
import { TextBlur } from '../../../../components/text-blur';
import { DomainUpsellIllustraction } from '../../../../domains/domain-list/components/domain-upsell-card/upsell-illustration';
import { formatDate } from '../../../../utils/datetime';
import { ApprovalGate, useIsApprovalGated } from '../../../approval/components/approval-gate';
import { useRecordViewOnce } from '../../../hooks/use-record-view-once';
import { DevSiteConfigurationModal } from '../../../licenses/components/site-configuration-modal';
import { MAX_CART_ITEM_QUANTITY } from '../../../products/hooks/use-shopping-cart';
import { getCartActionLabel } from '../../../products/utils/product-copy';
import { getWpcomTieredPrice, getWpcomTierPrices } from '../../../products/utils/product-pricing';
import { getTermPrice } from '../../../term-pricing/utils';
import { useSessionState } from '../../hooks/use-session-state';
import { CheckGrid, HostingFeatures, Testimonials } from '../content-sections';
import SelectedPlanCard from '../selected-plan-card';
import StepHeading from '../step-heading';
import type { WpcomTierPrice } from '../../../products/utils/product-pricing';
import type { TermPricing } from '../../../term-pricing/hooks/use-term-pricing';
import type { AgencyProduct, AgencyProductPromotion } from '@automattic/api-core';
import type { CSSProperties } from 'react';

// Past this many owned sites the volume tiers are all reached; the picker goes away.
const MAX_SITES_FOR_TIER_PICKER = 10;
// The volume tiers the design calls out; the price ladder has one for every count.
const TIER_CARD_UNITS = [ 2, 5, 7, 10 ];

interface WpcomSectionProps {
	plan: AgencyProduct;
	term: TermPricing;
	isReferralMode: boolean;
	ownedSites: number;
	isOwnedSitesReady: boolean;
	isAgencyApproved: boolean;
	availableDevSites?: number;
	devSiteLimit?: number;
	/** How many sites of this plan the cart holds, if any. */
	cartQuantity?: number;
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
		<Text variant="body-sm" tone="muted">
			{ sprintf(
				/* translators: %1$d is the promotion's discount percentage, %2$s the day it ends, e.g. "Dec 4". */
				__( '*Includes %1$d%% off for a limited time. Ends %2$s.' ),
				promotion.discount,
				formatDate( new Date( promotion.ends_at ), locale, { month: 'short', day: 'numeric' } )
			) }
		</Text>
	);
}

function DevSitesCallout( {
	availableDevSites,
	devSiteLimit,
	isAgencyApproved,
}: Pick< WpcomSectionProps, 'availableDevSites' | 'devSiteLimit' | 'isAgencyApproved' > ) {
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
					<Text tone="muted">
						<TextBlur isBlurred={ devSiteLimit === undefined }>
							{ sprintf(
								/* translators: %1$d is the number of free development licenses, %2$d how many are still available. */
								__(
									'Create up to %1$d WordPress.com development sites and only pay when you launch. %2$d of %1$d available.'
								),
								devSiteLimit ?? 0,
								availableDevSites ?? 0
							) }
						</TextBlur>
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
	plan,
	term,
	isReferralMode,
	ownedSites,
	isOwnedSitesReady,
	isAgencyApproved,
	availableDevSites,
	devSiteLimit,
	cartQuantity,
	onAddToCart,
	onOpenCart,
}: WpcomSectionProps ) {
	const { recordTracksEvent } = useAnalytics();
	const [ persistedQuantity, setQuantity ] = useSessionState(
		'wpcom-quantity',
		1,
		( stored ) => parseInt( stored, 10 ) || 1
	);
	const quantity = isReferralMode ? 1 : persistedQuantity;

	const pricing = getWpcomTieredPrice( plan, quantity, term, ownedSites );
	const termPrice = getTermPrice( pricing.discountedCost, plan.currency, term );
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
	const tiers = allTiers.filter(
		( tier ) => TIER_CARD_UNITS.includes( tier.units ) && tier.units > ownedSites
	);
	const showTierPicker = ! isReferralMode && ownedSites < MAX_SITES_FOR_TIER_PICKER;
	const maxTierUnits = tiers[ tiers.length - 1 ]?.units ?? 0;
	const isOverMaxTier = quantity + ownedSites > maxTierUnits;
	const selectedTierUnits = isOverMaxTier ? maxTierUnits : quantity + ownedSites;
	// Past the last tier every extra site is priced the same, so the last card
	// stays selected instead of pulling the quantity back down.
	const selectTier = ( units: number ) => {
		if ( units === maxTierUnits && isOverMaxTier ) {
			return;
		}
		setQuantity( units - ownedSites );
	};
	const nextTier = getNextTier( allTiers, quantity + ownedSites, pricing.pricePerUnit );

	const siteCountLabel =
		ownedSites > 0
			? sprintf(
					/* translators: %d is the number of new WordPress.com sites. */
					_n( '%d new WordPress.com site', '%d new WordPress.com sites', quantity ),
					quantity
				)
			: sprintf(
					/* translators: %d is the number of WordPress.com sites. */
					_n( '%d WordPress.com site', '%d WordPress.com sites', quantity ),
					quantity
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

	return (
		<div className="dashboard-marketplace-hosting__layout has-buy-bar">
			<Stack direction="column" gap="lg" className="dashboard-marketplace-hosting__layout-steps">
				<Card>
					<CardBody>
						<VStack spacing={ 5 }>
							<Stack direction="column" gap="md">
								<Stack gap="sm" align="center" justify="space-between" wrap="wrap">
									<StepHeading step={ 1 }>{ getQuantityHeading() }</StepHeading>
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
									<Text tone="muted">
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
											<Stack direction="column" gap="xs" align="flex-start">
												<Text variant="heading-md">
													<span>{ getMonthlyUnitPrice( pricing.pricePerUnit ) }</span>
													<Text tone="muted">{ __( '/site per month' ) }</Text>
												</Text>
												{ pricing.discountPercentage > 0 && (
													<Stack gap="sm" align="center" justify="flex-start">
														<Text tone="muted">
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
										{ nudge && <Text tone="muted">{ nudge }</Text> }
										{ showTierPicker && tiers.length > 0 && (
											<Stack
												direction="column"
												gap="sm"
												className="dashboard-marketplace-hosting__tiers-frame"
											>
												<div
													className="dashboard-marketplace-hosting__tiers"
													role="group"
													aria-label={ __( 'Volume tiers' ) }
													style={
														{
															'--tier-count': tiers.length,
															'--tier-narrow-columns': tiers.length % 2 ? 1 : 2,
														} as CSSProperties
													}
												>
													{ tiers.map( ( tier ) => {
														const isSelected = tier.units === selectedTierUnits;
														return (
															<Card
																key={ tier.units }
																className={ clsx( 'dashboard-marketplace-hosting__tier', {
																	'is-selected': isSelected,
																} ) }
																role="button"
																aria-pressed={ isSelected }
																tabIndex={ 0 }
																onClick={ () => selectTier( tier.units ) }
																onKeyDown={ ( event: React.KeyboardEvent ) => {
																	if ( event.key === 'Enter' || event.key === ' ' ) {
																		event.preventDefault();
																		selectTier( tier.units );
																	}
																} }
															>
																<CardBody>
																	<Stack direction="column" gap="xs">
																		<Text variant="heading-md">
																			{ sprintf(
																				/* translators: %d is the number of sites. */
																				_n( '%d site', '%d sites', tier.units ),
																				tier.units
																			) }
																		</Text>
																		<Text variant="body-sm" tone="muted">
																			<span>{ getMonthlyUnitPrice( tier.pricePerUnit ) }</span>
																			{ tier.pricePerUnit < tier.regularPricePerUnit && (
																				<span>
																					{ ' ' }
																					<s>{ getMonthlyUnitPrice( tier.regularPricePerUnit ) }</s>
																				</span>
																			) }
																		</Text>
																		<Text
																			variant="body-sm"
																			className="dashboard-marketplace-hosting__tier-discount"
																		>
																			{ tier.discountPercentage > 0
																				? sprintf(
																						/* translators: %d is the discount percentage. */
																						__( '%d%% off' ),
																						tier.discountPercentage
																					)
																				: '' }
																		</Text>
																	</Stack>
																</CardBody>
															</Card>
														);
													} ) }
												</div>
											</Stack>
										) }
									</Stack>
								) }
							</Stack>
							<CardDivider />
							<Stack direction="column" gap="md">
								<Heading level={ 4 } size={ 13 }>
									{ __( 'What’s included' ) }
								</Heading>
								<CheckGrid
									columns={ 3 }
									items={ [
										__( '50GB of storage' ),
										__( 'Free staging site' ),
										__( 'Unrestricted bandwidth' ),
										__( 'Global CDN with 28+ locations' ),
										__( 'Real-time backups' ),
										__( '24/7 expert support' ),
									] }
								/>
							</Stack>
						</VStack>
					</CardBody>
				</Card>
				<DevSitesCallout
					availableDevSites={ availableDevSites }
					devSiteLimit={ devSiteLimit }
					isAgencyApproved={ isAgencyApproved }
				/>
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
						<Text variant="heading-xl" className="dashboard-marketplace-hosting__rail-price">
							<TextBlur isBlurred={ ! isOwnedSitesReady } length={ 9 }>
								{ termPrice.price }
							</TextBlur>
							<Text tone="muted">{ __( '/month' ) }</Text>
						</Text>
					}
					compactPrice={ isOwnedSitesReady ? termPrice.price : undefined }
					notes={
						isOwnedSitesReady && (
							<Stack direction="column" gap="xs">
								{ termPrice.billed && <Text tone="muted">{ termPrice.billed }</Text> }
								{ pricing.discountPercentage > 0 && (
									<Text tone="muted">
										<s>{ formatCurrency( pricing.actualCost, plan.currency ) }</s>
										<span>{ ' · ' + saveNote }</span>
									</Text>
								) }
								{ pricing.discountPercentage > 0 && ownedSites > 0 && (
									<Text tone="muted">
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
							disabled={ ! isOwnedSitesReady }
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
						promotion && isOwnedSitesReady ? (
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
