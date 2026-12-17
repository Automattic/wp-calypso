import { formatCurrency } from '@automattic/number-formatters';
import { Button, __experimentalText as Text } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { check } from '@wordpress/icons';
import { Link, Stack } from '@wordpress/ui';
import clsx from 'clsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { Callout } from '../../../../components/callout';
import { Card, CardBody } from '../../../../components/card';
import Divider from '../../../../components/divider';
import { useContactSupport } from '../../../hooks/use-contact-support';
import { PRESSABLE_INTRODUCTORY_OFFER_TERMS_URL } from '../../../overview/constants';
import PressablePremiumGate from '../../../pressable/components/pressable-premium-gate';
import PressableUsageCard from '../../../pressable/components/pressable-usage-card';
import {
	PLAN_CATEGORY_PREMIUM,
	areSignaturePlansFor,
	getDefaultPlanCategoryTab,
	getMinimumSelectableIndex,
	getPlanCategories,
	getPlanCategoryTabs,
	getPressablePlanInfo,
	getPressablePlanName,
	isLowPlanCategory,
	isLowTabDisabled,
	isSignatureCatalogPlan,
	sortPlansForCategory,
} from '../../../pressable/utils/plans';
import { getCartActionLabel } from '../../../products/utils/product-copy';
import { getProductPriceInfo } from '../../../products/utils/product-pricing';
import { getTermPrice } from '../../../term-pricing/utils';
import { useKeyedSessionState, useSessionState } from '../../hooks/use-session-state';
import { CheckGrid, HostingFeatures, JetpackComplete, Testimonials } from '../content-sections';
import OptionCards from '../option-cards';
import PressablePlanTable, { CUSTOM_PLAN_OPTION } from '../pressable-plan-table';
import SelectedPlanCard from '../selected-plan-card';
import StepHeading from '../step-heading';
import demoIllustration from './demo-callout-illustration.svg';
import type { PressablePlan } from '../../../pressable/utils/plans';
import type { PressableOwnershipType } from '../../../pressable/utils/products';
import type { TermPricing } from '../../../term-pricing/hooks/use-term-pricing';
import type { PlanRow } from '../pressable-plan-table';
import type { AgencyProduct } from '@automattic/api-core';

const PRESSABLE_DEMO_URL = 'https://pressable.com/request-demo';

interface PressableSectionProps {
	/** The Pressable hosting plans in the catalog. */
	products: AgencyProduct[];
	/** The plan the agency bought for itself, if any. */
	existingPlan?: AgencyProduct;
	ownership: PressableOwnershipType;
	term: TermPricing;
	isReferralMode: boolean;
	getCartQuantity: ( plan: AgencyProduct ) => number | undefined;
	onAddToCart: ( plan: AgencyProduct, quantity: number ) => void;
	onOpenCart: () => void;
}

/** What the Premium gate names when nothing is picked: Custom, or the agency's own Premium plan on the legacy catalog. */
function getPremiumGateLabel(
	selectedProduct: AgencyProduct | undefined,
	hasPremiumPlans: boolean,
	existingPlan: AgencyProduct | undefined
) {
	if ( selectedProduct ) {
		return selectedProduct.name;
	}
	if ( hasPremiumPlans ) {
		return __( 'Pressable Custom' );
	}
	return existingPlan && getPressablePlanInfo( existingPlan )?.category === PLAN_CATEGORY_PREMIUM
		? existingPlan.name
		: __( 'Pressable Premium' );
}

// The first plan of a category the agency can move up to. Premium is one
// dedicated site sold to a client rather than a step up from a pooled plan, so
// only a Premium plan sets a floor on it.
function getPlanFloor(
	category: string,
	options: PressablePlan[],
	existingPlan: PressablePlan | undefined
) {
	if ( category === PLAN_CATEGORY_PREMIUM && existingPlan?.category !== PLAN_CATEGORY_PREMIUM ) {
		return 0;
	}
	return getMinimumSelectableIndex( category, options, existingPlan );
}

function ScheduleDemoCallout() {
	const { recordTracksEvent } = useAnalytics();
	return (
		<Callout
			title={ __( 'Want a guided tour? Schedule a demo' ) }
			titleAs="h3"
			description={
				<Text variant="muted">
					{ __(
						'Our experts are happy to give you a one-on-one tour of our platform and the free perks that come with Pressable.'
					) }
				</Text>
			}
			image={ demoIllustration }
			imageAlt=""
			imageVariant="full-bleed"
			actions={
				<Button
					variant="secondary"
					size="compact"
					href={ PRESSABLE_DEMO_URL }
					target="_blank"
					rel="noreferrer"
					onClick={ () =>
						recordTracksEvent( 'calypso_a4a_marketplace_hosting_pressable_schedule_demo_click' )
					}
				>
					{ __( 'Schedule a demo ↗' ) }
				</Button>
			}
		/>
	);
}

export default function PressableSection( {
	products,
	existingPlan,
	ownership,
	term,
	isReferralMode,
	getCartQuantity,
	onAddToCart,
	onOpenCart,
}: PressableSectionProps ) {
	const { recordTracksEvent } = useAnalytics();
	const { openContactForm } = useContactSupport();

	const existingPlanInfo = useMemo(
		() => ( existingPlan ? getPressablePlanInfo( existingPlan ) : undefined ),
		[ existingPlan ]
	);
	const areSignaturePlans = areSignaturePlansFor( existingPlanInfo, isReferralMode );
	// Referrals start from a clean slate: the agency's own plan sets no floor.
	const existingPressablePlan = isReferralMode ? undefined : existingPlanInfo;

	// Agencies on a legacy plan keep the legacy catalog, without the Premium plans.
	const catalog = useMemo(
		() =>
			products.filter( ( product ) => {
				const plan = getPressablePlanInfo( product );
				return !! plan && isSignatureCatalogPlan( plan ) === areSignaturePlans;
			} ),
		[ products, areSignaturePlans ]
	);
	const catalogPlans = useMemo(
		() => catalog.map( getPressablePlanInfo ).filter( ( plan ): plan is PressablePlan => !! plan ),
		[ catalog ]
	);

	const hasPremiumPlans = catalogPlans.some( ( plan ) => plan.category === PLAN_CATEGORY_PREMIUM );

	const { lowCategory, highCategory } = getPlanCategories( areSignaturePlans );
	const lowOptions = useMemo(
		() => sortPlansForCategory( catalogPlans, lowCategory ),
		[ catalogPlans, lowCategory ]
	);
	const disableLowTab = isLowTabDisabled( existingPressablePlan, lowOptions );

	// An agency on the largest low-tier plan can only move up to the high tier.
	const ownTab = getDefaultPlanCategoryTab( existingPressablePlan, areSignaturePlans );
	const defaultTab = ownTab === lowCategory && disableLowTab ? highCategory : ownTab;
	const [ storedTab, setSelectedTab ] = useSessionState( 'pressable-tab', defaultTab );
	const tabs = getPlanCategoryTabs( areSignaturePlans, hasPremiumPlans );
	// The stored tab is shared with classic and may not exist in this catalog
	// (e.g. after toggling referral mode), so fall back like classic's TabPanel.
	// A disabled low tab falls back the same way.
	const isStoredTabOpen =
		tabs.some( ( tab ) => tab.key === storedTab ) &&
		! ( storedTab === lowCategory && disableLowTab );
	const selectedTab = isStoredTabOpen ? storedTab : defaultTab;
	const { getValue: getPersistedSlug, setValue: persistSlug } =
		useKeyedSessionState< string >( 'pressable-plan' );
	// `null` is the custom plan; `undefined` means nothing is chosen yet.
	const [ selectedSlug, setSelectedSlug ] = useState< string | null | undefined >( undefined );

	const tabOptions = useMemo(
		() => sortPlansForCategory( catalogPlans, selectedTab ),
		[ catalogPlans, selectedTab ]
	);
	const minimumIndex = getPlanFloor( selectedTab, tabOptions, existingPressablePlan );
	const isLowTab = selectedTab === lowCategory;
	const hasCustomOption = ! isLowTab;

	// Restore the plan chosen on this tab, else start from the agency's plan, else the tab's default.
	const hasUsedExistingPlan = useRef( false );
	useEffect( () => {
		if ( catalog.length === 0 ) {
			return;
		}
		const persisted = getPersistedSlug( selectedTab );
		if ( persisted && catalog.some( ( product ) => product.slug === persisted ) ) {
			setSelectedSlug( persisted );
			return;
		}
		if ( ! isReferralMode && existingPlan && ! hasUsedExistingPlan.current ) {
			hasUsedExistingPlan.current = true;
			if ( existingPlanInfo?.category === selectedTab ) {
				setSelectedSlug( existingPlan.slug );
				persistSlug( selectedTab, existingPlan.slug );
				return;
			}
		}
		setSelectedSlug( tabOptions[ 0 ]?.slug ?? null );
	}, [
		catalog,
		tabOptions,
		selectedTab,
		getPersistedSlug,
		persistSlug,
		isReferralMode,
		existingPlan,
		existingPlanInfo,
	] );

	// Plans below the agency's current plan can't be picked: bump the selection up to the first one that can.
	useEffect( () => {
		if ( ! selectedSlug ) {
			return;
		}
		const index = tabOptions.findIndex( ( plan ) => plan.slug === selectedSlug );
		if ( index >= 0 && index < minimumIndex && minimumIndex < tabOptions.length ) {
			setSelectedSlug( tabOptions[ minimumIndex ].slug );
		}
	}, [ selectedSlug, tabOptions, minimumIndex ] );

	const selectPlan = ( value: string ) => {
		const slug = value === CUSTOM_PLAN_OPTION ? null : value;
		recordTracksEvent( 'calypso_a4a_marketplace_hosting_pressable_select_plan', {
			slug: slug ?? undefined,
		} );
		setSelectedSlug( slug );
		if ( slug ) {
			persistSlug( selectedTab, slug );
		}
	};

	const selectedProduct = selectedSlug
		? catalog.find( ( product ) => product.slug === selectedSlug )
		: undefined;
	const isCustomPlan = selectedSlug === null;
	const isPremiumTab = selectedTab === PLAN_CATEGORY_PREMIUM;
	// Agencies on a legacy plan have no Premium plans to pick from.
	const hasPlanPicker = ! isPremiumTab || hasPremiumPlans;
	// Premium plans are only sold through referrals for now.
	const showPremiumGate = isPremiumTab && ! isReferralMode;

	const showUsage = !! existingPlan && ! isReferralMode;

	const priceInfo = selectedProduct
		? getProductPriceInfo( selectedProduct, term, {
				applyIntroductoryPrice: isReferralMode || ownership !== 'agency',
			} )
		: undefined;
	const hasIntroductoryDiscount = !! priceInfo && priceInfo.regularPrice !== undefined;

	const planName = selectedProduct ? getPressablePlanName( selectedProduct.name ) : __( 'Custom' );

	const gateLabel = getPremiumGateLabel( selectedProduct, hasPremiumPlans, existingPlan );

	// Plans below the agency's own can't be bought, so they're left out; its own plan stays, marked.
	const planRows = tabOptions
		.filter( ( plan, index ) => index >= minimumIndex || plan.slug === existingPressablePlan?.slug )
		.map( ( plan ) => ( {
			plan,
			product: catalog.find( ( candidate ) => candidate.slug === plan.slug ),
		} ) )
		.filter( ( row ): row is PlanRow => !! row.product );

	const premiumOptions = sortPlansForCategory( catalogPlans, PLAN_CATEGORY_PREMIUM );
	// Legacy Premium owners get a catalog without Premium plans, so there's nothing to compare.
	const isPremiumTabBelowPlan =
		hasPremiumPlans &&
		existingPressablePlan?.category === PLAN_CATEGORY_PREMIUM &&
		getPlanFloor( PLAN_CATEGORY_PREMIUM, premiumOptions, existingPressablePlan ) >=
			premiumOptions.length;

	const planTypeOptions = tabs.map( ( tab ) => {
		const isBelowPlan =
			( tab.key === lowCategory && disableLowTab ) ||
			( tab.key === PLAN_CATEGORY_PREMIUM && isPremiumTabBelowPlan );
		// On the largest plan of the low tier, that tier is the agency's own, not below it.
		const isOwnLowTier =
			tab.key === lowCategory && isLowPlanCategory( existingPressablePlan?.category );
		let tag;
		if ( isBelowPlan ) {
			tag = isOwnLowTier ? __( 'Your plan type' ) : __( 'Below your plan' );
		} else if ( tab.key === PLAN_CATEGORY_PREMIUM && ! isReferralMode ) {
			tag = __( 'Referral only' );
		}
		return {
			value: tab.key,
			label: tab.label,
			description: tab.description,
			disabled: isBelowPlan,
			tag,
		};
	} );

	const renderRail = () => {
		if ( isCustomPlan || ! selectedProduct || ! priceInfo ) {
			return (
				<SelectedPlanCard
					label={ __( 'Pressable Custom' ) }
					price={
						<Text size={ 24 } weight={ 600 }>
							{ __( 'Custom pricing' ) }
						</Text>
					}
					assurance={
						isReferralMode
							? __( 'Commission on every payment your client makes, paid out quarterly.' )
							: undefined
					}
					action={
						<Button
							variant="primary"
							__next40pxDefaultSize
							onClick={ () => {
								recordTracksEvent( 'calypso_a4a_marketplace_hosting_pressable_contact_us_click' );
								openContactForm();
							} }
						>
							{ isReferralMode ? __( 'Contact us to refer' ) : __( 'Contact us' ) }
						</Button>
					}
				/>
			);
		}

		const isCurrentPlan = ! isReferralMode && existingPlan?.slug === selectedProduct.slug;
		const isUpgrade = ! isReferralMode && !! existingPlan && ! isCurrentPlan;
		const isInCart = ! isCurrentPlan && !! getCartQuantity( selectedProduct );
		const hasOtherPlanInCart = products.some(
			( product ) =>
				product.slug !== selectedProduct.slug &&
				product.family_slug === selectedProduct.family_slug &&
				!! getCartQuantity( product )
		);
		const getCtaLabel = () => {
			if ( isInCart ) {
				return getCartActionLabel( isReferralMode, true, true );
			}
			if ( hasOtherPlanInCart && isReferralMode ) {
				/* translators: %s is the name of the plan. */
				return sprintf( __( 'Update referral to %s' ), planName );
			}
			if ( hasOtherPlanInCart && ! isCurrentPlan ) {
				/* translators: %s is the name of the plan. */
				return sprintf( __( 'Update cart to %s' ), planName );
			}
			if ( isReferralMode ) {
				/* translators: %s is the name of the plan. */
				return sprintf( __( 'Add %s to referral' ), planName );
			}
			if ( isCurrentPlan ) {
				return __( 'Your current plan' );
			}
			if ( isUpgrade ) {
				/* translators: %s is the name of the plan. */
				return sprintf( __( 'Upgrade to %s' ), planName );
			}
			/* translators: %s is the name of the plan. */
			return sprintf( __( 'Add %s to cart' ), planName );
		};
		const ctaLabel = getCtaLabel();
		const termPrice = getTermPrice(
			priceInfo.price,
			selectedProduct.currency,
			term,
			priceInfo.billingTerm
		);

		return (
			<SelectedPlanCard
				label={ selectedProduct.name }
				price={
					<Text size={ 24 } weight={ 600 } className="dashboard-marketplace-hosting__rail-price">
						<span>{ termPrice.price }</span>
						<Text as="span" variant="muted" size={ 13 } weight={ 400 }>
							{ __( '/month' ) }
						</Text>
					</Text>
				}
				compactPrice={ termPrice.price }
				notes={
					<Stack direction="column" gap="xs">
						{ termPrice.billed && <Text variant="muted">{ termPrice.billed }</Text> }
						{ hasIntroductoryDiscount && (
							<Text variant="muted">
								<s>{ formatCurrency( priceInfo.regularPrice ?? 0, selectedProduct.currency ) }</s>
								<span>
									{ ' · ' +
										sprintf(
											/* translators: %s is the amount saved, e.g. "US$125.00". The asterisk marks a limited time offer. */
											__( 'Save %s*' ),
											formatCurrency(
												( priceInfo.regularPrice ?? 0 ) - priceInfo.price,
												selectedProduct.currency
											)
										) }
								</span>
							</Text>
						) }
						{ isUpgrade && existingPlan && (
							<Text variant="muted">
								{ sprintf(
									/* translators: %s is the name of the plan the agency owns today. */
									__( 'Replaces your current %s plan.' ),
									getPressablePlanName( existingPlan.name )
								) }
							</Text>
						) }
					</Stack>
				}
				assurance={
					isReferralMode
						? __( 'Commission on every payment your client makes, paid out quarterly.' )
						: __( 'Cancel anytime.' )
				}
				action={
					<Button
						variant={ isInCart ? 'secondary' : 'primary' }
						__next40pxDefaultSize
						icon={ isInCart ? check : undefined }
						disabled={ isCurrentPlan }
						onClick={ () => {
							if ( isInCart ) {
								recordTracksEvent( 'calypso_a4a_marketplace_hosting_view_cart_click', {
									host: 'pressable',
									slug: selectedProduct.slug,
								} );
								onOpenCart();
								return;
							}
							recordTracksEvent( 'calypso_a4a_marketplace_hosting_pressable_select_plan_click', {
								slug: selectedProduct.slug,
							} );
							onAddToCart( selectedProduct, 1 );
						} }
					>
						{ ctaLabel }
					</Button>
				}
				footnote={
					hasIntroductoryDiscount ? (
						<Text variant="muted" size={ 12 }>
							{ createInterpolateElement( __( '*Limited time only. <a>See details</a>' ), {
								a: (
									<Link
										openInNewTab
										href={ PRESSABLE_INTRODUCTORY_OFFER_TERMS_URL }
										children={ null }
									/>
								),
							} ) }
						</Text>
					) : undefined
				}
			/>
		);
	};

	return (
		<div
			className={ clsx( 'dashboard-marketplace-hosting__layout', {
				'has-buy-bar': ! showPremiumGate,
			} ) }
		>
			<Stack direction="column" gap="lg" className="dashboard-marketplace-hosting__layout-steps">
				<Card>
					<CardBody>
						<Stack direction="column" gap="xl">
							<Stack direction="column" gap="lg">
								<StepHeading step={ 1 }>{ __( 'Choose a plan type' ) }</StepHeading>
								<OptionCards
									label={ __( 'Plan type' ) }
									options={ planTypeOptions }
									selected={ selectedTab }
									onSelect={ setSelectedTab }
								/>
							</Stack>
							{ hasPlanPicker && (
								<Stack direction="column" gap="lg">
									<StepHeading step={ 2 }>{ __( 'Select your plan' ) }</StepHeading>
									<PressablePlanTable
										rows={ planRows }
										withCustom={ hasCustomOption }
										selected={ isCustomPlan ? CUSTOM_PLAN_OPTION : ( selectedSlug ?? '' ) }
										currentSlug={ existingPressablePlan?.slug }
										isPremium={ isPremiumTab }
										onSelect={ selectPlan }
									/>
									{ isCustomPlan && (
										<CheckGrid
											items={ [
												__( 'Custom WordPress installs' ),
												__( 'Custom visits per month' ),
												__( 'Custom storage per month' ),
												__( 'Unmetered bandwidth' ),
											] }
										/>
									) }
								</Stack>
							) }
						</Stack>
					</CardBody>
				</Card>
				<ScheduleDemoCallout />
			</Stack>
			<Stack direction="column" gap="2xl" className="dashboard-marketplace-hosting__layout-more">
				<Divider style={ { color: 'var(--dashboard-overview__divider-color)' } } />
				<HostingFeatures brand="pressable" />
				<JetpackComplete />
				<Testimonials brand="pressable" />
			</Stack>
			<Stack
				direction="column"
				gap="lg"
				justify="flex-start"
				className="dashboard-marketplace-hosting__rail"
			>
				{ showPremiumGate ? <PressablePremiumGate label={ gateLabel } /> : renderRail() }
				{ showUsage && <PressableUsageCard existingPlan={ existingPlan } /> }
			</Stack>
		</div>
	);
}
