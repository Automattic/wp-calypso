import './style.scss';

import {
	is100Year,
	isDomainProduct,
	isDomainTransfer,
	isGoogleWorkspace,
	isTitanMail,
	isWpComPlan,
} from '@automattic/calypso-products';
import { FormStatus, useFormStatus } from '@automattic/composite-checkout';
import { useLocale } from '@automattic/i18n-utils';
import { useShoppingCart } from '@automattic/shopping-cart';
import {
	EmailMeta,
	LineItemExpiryDates,
	LineItemSublabelAndPrice,
	canItemBeRemovedFromCart,
	getPartnerCoupon,
	getItemIntroductoryOfferDisplay,
	groupBundleLineItems,
	hasQuantityBreakdown,
	isWpComProductRenewal,
	returnModalCopyForProduct,
} from '@automattic/wpcom-checkout';
import { archive, box, brush, envelope, globe, plugins, wordpress } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import { useRef } from 'react';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { useGetProductVariants } from 'calypso/my-sites/checkout/src/hooks/product-variants';
import {
	useCheckoutCartKey,
	useCheckoutUser,
} from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import { NON_PRIMARY_DOMAINS_TO_FREE_USERS } from 'calypso/state/current-user/constants';
import { PreviewDomainTerms } from '../../claim-preview/preview-domain-terms';
import { PreviewSiteCard } from '../../claim-preview/preview-site-card';
import { useCheckoutRedesignIdeas } from '../ideas-context';
import { DomainsCard } from './domains-card';
import { BreakAtDots, CartCard, CartItem, RemoveLink } from './item';
import { PlanCard } from './plan-card';
import { formatPrice } from './prices';
import { getRenewalUntil } from './renewal-line';
import { TermSelect } from './term-select';
import type { PreviewSite } from '../../claim-preview/use-preview-site';
import type { OnChangeItemVariant } from '../../item-variation-picker';
import type { RemoveProductFromCart, ResponseCartProduct } from '@automattic/shopping-cart';
import type { CartBundleLineItem } from '@automattic/wpcom-checkout';
import type { ReactNode } from 'react';

/**
 * A plan with terms to pick. A gift is bought outright for someone else: a
 * one-time item, no term to pick.
 */
export function isNewPlan( product: ResponseCartProduct ) {
	return (
		isWpComPlan( product.product_slug ) &&
		! isWpComProductRenewal( product ) &&
		! product.is_gift_purchase &&
		! is100Year( product )
	);
}

/**
 * The cart as cards, in one order: plans, then every domain in one card, then
 * everything else. Each card uses the cart's own data and today's actions for
 * changing a term or a registration length and for removing an item.
 *
 * `show` splits them between two places for signup: the plans as rows for
 * the summary's card, and the cards for everything else.
 */
export function CartCards( {
	removeProductFromCart,
	onChangeSelection,
	show = 'all',
	preview,
}: {
	removeProductFromCart: RemoveProductFromCart;
	onChangeSelection?: OnChangeItemVariant;
	show?: 'all' | 'plans-in-summary' | 'all-but-plans' | 'preview';
	/**
	 * The preview site this purchase keeps, and the domain picked for it. Its card
	 * (`show="preview"`) has the domain and the search, so the others leave them out.
	 */
	preview?: { site: PreviewSite; domain?: string };
} ) {
	const translate = useTranslate();
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const { formStatus } = useFormStatus();
	const isDisabled = formStatus !== FormStatus.READY;
	const { products } = responseCart;
	// As today's line items: no term to pick with a partner coupon or in a
	// 100-Year plan's cart, or on an item that hides its terms.
	const canChangeTerms =
		! getPartnerCoupon( { coupon: responseCart.coupon } ) && ! products.some( is100Year );
	const termChangeFor = ( product: ResponseCartProduct ) =>
		canChangeTerms && ! product.extra?.hideProductVariants ? onChangeSelection : undefined;
	const siteId = typeof cartKey === 'number' ? cartKey : undefined;
	// The search adds to the site's cart. Siteless carts don't offer it, except
	// single-page signup's, where the domain is picked before the site exists.
	const { isSignup } = useCheckoutRedesignIdeas();
	const hasDomainSearch = !! siteId || isSignup;

	const isDomain = ( product: ResponseCartProduct ) =>
		isDomainProduct( product ) || isDomainTransfer( product );
	const plans = products.filter( isNewPlan );
	// A plan switched to monthly keeps its `domain_to_bundle`, but the domain isn't free.
	const plansWithFreeDomain = plans.filter(
		( plan ) => Number( plan.months_per_bill_period ) >= 12
	);
	const domains = products.filter( ( product ) => ! isNewPlan( product ) && isDomain( product ) );
	// The plan's own domain first, as the domain search's cart lists it. The
	// free year can move to another domain when a length changes; the rows
	// keep the order they first had, so the one just changed stays in place.
	const firstPlanDomain = useRef< string | undefined >( undefined );
	if ( firstPlanDomain.current === undefined && responseCart.bundled_domain ) {
		firstPlanDomain.current = responseCart.bundled_domain;
	}
	domains.sort(
		( a, b ) =>
			Number( b.meta === firstPlanDomain.current ) - Number( a.meta === firstPlanDomain.current )
	);
	const previewProduct = domains.find( ( product ) => product.meta === preview?.domain );
	const listedDomains = domains.filter( ( product ) => product !== previewProduct );
	const others = products.filter( ( product ) => ! isNewPlan( product ) && ! isDomain( product ) );
	const freeDomain = domains.find(
		( product ) => product.item_subtotal_integer === 0 && product.item_original_cost_integer > 0
	);

	// As today's line items, for the dialogs only today's checkout words.
	const user = useCheckoutUser();
	const isPwpoUser = !! user?.meta?.data?.flags?.active_flags?.includes(
		NON_PRIMARY_DOMAINS_TO_FREE_USERS
	);
	const hasBundledDomainsInCart = products.some(
		( product ) =>
			( product.is_domain_registration || product.product_slug === 'domain_transfer' ) &&
			product.is_bundled
	);
	const hasMarketplaceProductsInCart = products.some(
		( product ) =>
			product.extra.is_marketplace_product === true ||
			product.product_slug.startsWith( 'wp_mp_theme' )
	);

	const getRemove = ( product: ResponseCartProduct ) => {
		if ( ! canItemBeRemovedFromCart( product, responseCart ) ) {
			return undefined;
		}
		const name = isDomain( product ) ? product.meta : product.product_name;
		// Gifts and renewals keep today's dialogs: what removing them leaves
		// behind (an expiry date kept, products that depend on the plan).
		const todaysCopy =
			product.is_gift_purchase || isWpComProductRenewal( product )
				? returnModalCopyForProduct(
						product,
						translate,
						hasBundledDomainsInCart,
						hasMarketplaceProductsInCart,
						false,
						isPwpoUser
					)
				: undefined;
		// A gift is all or nothing, as today: part of one could leave the
		// site needing other purchases to work through the gift's period.
		const uuidsToRemove = product.is_gift_purchase
			? products.filter( ( item ) => item.is_gift_purchase ).map( ( item ) => item.uuid )
			: [ product.uuid ];
		let description: ReactNode = translate( 'You can add it again later.' );
		if ( todaysCopy ) {
			description = todaysCopy.description;
		} else if ( isNewPlan( product ) && freeDomain ) {
			description = translate(
				'%(domain)s is free with the plan. Without it, the domain costs %(price)s a year.',
				{
					args: {
						domain: freeDomain.meta,
						price: formatPrice( freeDomain.item_original_cost_integer, freeDomain.currency ),
					},
				}
			);
		}
		return (
			<RemoveLink
				name={ name }
				title={ todaysCopy?.title }
				description={ description }
				disabled={ isDisabled }
				onPress={ () =>
					recordTracksEvent( 'calypso_checkout_composite_delete_product_press', {
						product_name: product.product_slug,
					} )
				}
				onCancel={ () => recordTracksEvent( 'calypso_checkout_composite_cancel_delete_product' ) }
				onRemove={ () => {
					recordTracksEvent( 'calypso_checkout_composite_delete_product', {
						product_name: product.product_slug,
					} );
					Promise.all( uuidsToRemove.map( removeProductFromCart ) ).catch( () => {
						// CartMessages shows the error.
					} );
				} }
			/>
		);
	};

	// All or nothing, as today: the cart drops the rest of a bundle that's missing a domain.
	const getRemoveBundle = ( { groupId, products: members }: CartBundleLineItem ) =>
		members.every( ( product ) => canItemBeRemovedFromCart( product, responseCart ) ) ? (
			<RemoveLink
				name={ String( translate( 'Domain Bundle' ) ) }
				title={ String( translate( 'Remove domain bundle' ) ) }
				description={ translate(
					'Removing this domain bundle will remove its %(domainCount)d domain from your cart.',
					'Removing this domain bundle will remove all %(domainCount)d domains from your cart.',
					{ count: members.length, args: { domainCount: members.length } }
				) }
				disabled={ isDisabled }
				onRemove={ () => {
					recordTracksEvent( 'calypso_domain_bundle_removed_from_cart', {
						domain_bundle_group_id: groupId,
						domain_count: members.length,
					} );
					Promise.all( members.map( ( { uuid } ) => removeProductFromCart( uuid ) ) ).catch( () => {
						// CartMessages shows the error.
					} );
				} }
			/>
		) : undefined;

	const planCards = plans.map( ( product, index ) => (
		<PlanCard
			// Changing the term replaces the product (a new uuid); keeping the
			// card mounted keeps focus on the term the shopper just picked.
			// eslint-disable-next-line react/no-array-index-key
			key={ `plan-${ index }` }
			product={ product }
			hasDomainInCart={ domains.length > 0 }
			onChangeSelection={ termChangeFor( product ) }
			remove={ getRemove( product ) }
			isDisabled={ isDisabled }
			isInSummary={ show === 'plans-in-summary' }
		/>
	) );
	if ( show === 'plans-in-summary' ) {
		return <>{ planCards }</>;
	}

	const planDomain = plansWithFreeDomain.find( ( plan ) => plan.extra?.domain_to_bundle )?.extra
		.domain_to_bundle;

	if ( show === 'preview' ) {
		// No dialog: picking the domain again is just as quick.
		const removePreviewDomain =
			previewProduct && ! isDisabled && canItemBeRemovedFromCart( previewProduct, responseCart )
				? () => {
						recordTracksEvent( 'calypso_checkout_composite_delete_product', {
							product_name: previewProduct.product_slug,
						} );
						removeProductFromCart( previewProduct.uuid ).catch( () => {
							// CartMessages shows the error.
						} );
					}
				: undefined;
		return (
			preview && (
				<PreviewSiteCard
					site={ preview.site }
					domain={ preview.domain }
					onRemoveDomain={ removePreviewDomain }
				>
					{ previewProduct ? (
						<PreviewDomainTerms
							product={ previewProduct }
							onChangeSelection={ canChangeTerms ? onChangeSelection : undefined }
							isDisabled={ isDisabled }
							planName={ plans[ 0 ]?.product_name }
							isPlanDomain={ !! planDomain && planDomain === previewProduct.meta }
							isFreeYearUnsettled={ !! planDomain && listedDomains.length > 0 }
						/>
					) : (
						plansWithFreeDomain.length > 0 && (
							<p className="claim-preview-card__offer">
								{ translate( 'Pick your own domain. First year is free.' ) }
							</p>
						)
					) }
				</PreviewSiteCard>
			)
		);
	}

	const hasListedDomains =
		listedDomains.length > 0 || ( ! preview && plans.length > 0 && hasDomainSearch );
	if ( preview && show === 'all-but-plans' && ! hasListedDomains && ! others.length ) {
		return null;
	}

	return (
		<div className="checkout-redesign-cart-cards">
			{ show === 'all' && planCards }
			{ hasListedDomains && (
				<DomainsCard
					siteId={ siteId }
					hasSearch={ hasDomainSearch && ! preview }
					hasFreeFirstYear={ isSignup && plansWithFreeDomain.length > 0 }
					items={ groupBundleLineItems( listedDomains ) }
					onChangeSelection={ canChangeTerms ? onChangeSelection : undefined }
					getRemove={ ( item ) =>
						item.type === 'bundle' ? getRemoveBundle( item ) : getRemove( item.product )
					}
					isDisabled={ isDisabled }
					planName={ plans[ 0 ]?.product_name }
					planDomain={ planDomain }
				/>
			) }
			{ others.length > 0 && (
				<CartCard>
					{ others.map( ( product, index ) => (
						<OtherItem
							// Changing the term replaces the product (a new uuid); keeping the
							// item mounted keeps focus on its menu.
							// eslint-disable-next-line react/no-array-index-key
							key={ `other-${ index }` }
							product={ product }
							remove={ getRemove( product ) }
							onChangeSelection={ canChangeTerms ? onChangeSelection : undefined }
							isDisabled={ isDisabled }
						/>
					) ) }
				</CartCard>
			) }
		</div>
	);
}

/** The tile's icon for any item: the plan's WordPress mark, a domain's globe, or what the item is. */
export function getProductIcon( product: ResponseCartProduct ) {
	if ( isWpComPlan( product.product_slug ) ) {
		return wordpress;
	}
	if ( isDomainProduct( product ) ) {
		return globe;
	}
	return getItemIcon( product );
}

function getItemIcon( product: ResponseCartProduct ) {
	if ( isTitanMail( product ) || isGoogleWorkspace( product ) ) {
		return envelope;
	}
	if ( product.product_slug.includes( 'theme' ) ) {
		return brush;
	}
	if ( product.product_slug.includes( 'space' ) || product.product_slug.includes( 'storage' ) ) {
		return archive;
	}
	if (
		product.product_slug.includes( 'plugin' ) ||
		product.product_slug.includes( 'marketplace' )
	) {
		return plugins;
	}
	return box;
}

/** Anything that isn't a new plan or a domain: email, add-ons, renewals, services. */
function OtherItem( {
	product,
	remove,
	onChangeSelection,
	isDisabled,
}: {
	product: ResponseCartProduct;
	remove: ReactNode;
	onChangeSelection?: OnChangeItemVariant;
	isDisabled: boolean;
} ) {
	const translate = useTranslate();
	const variants = useGetProductVariants( product );
	// Today's term picker: on anything with another term, but not on a
	// renewal or a gift, or when the item hides its terms.
	const canPickTerm =
		!! onChangeSelection &&
		variants.length > 1 &&
		! product.is_renewal &&
		! product.is_gift_purchase &&
		! product.extra?.hideProductVariants;
	const locale = useLocale();
	const currency = product.currency;
	const price = product.item_subtotal_integer;
	const regular = product.item_original_subtotal_integer;
	const renewal = formatPrice( product.item_original_cost_integer, currency );
	const months = product.months_per_bill_period;

	// As designed: what a gift or a renewal buys, else what it renews at.
	const line = ( () => {
		if ( product.is_gift_purchase ) {
			const years = Math.max( 1, Math.round( ( months ?? 12 ) / 12 ) );
			return translate(
				'Gift, one-time payment for %(years)d year',
				'Gift, one-time payment for %(years)d years',
				{ count: years, args: { years } }
			);
		}
		if ( is100Year( product ) ) {
			return translate( 'One-time payment for 100 years' );
		}
		if ( ! months || product.is_one_time_purchase ) {
			return translate( 'One-time payment' );
		}
		const renewalUntil = getRenewalUntil( product, locale, translate );
		if ( renewalUntil ) {
			return (
				<>
					{ renewalUntil }
					{ /* Today's check against renewing by mistake, far from expiry. */ }
					<LineItemExpiryDates product={ product } />
				</>
			);
		}
		const amount = <strong>{ renewal }</strong>;
		if ( months === 1 ) {
			return translate( 'Renews at {{amount/}}/month', { components: { amount } } );
		}
		if ( months === 12 ) {
			return translate( 'Renews at {{amount/}}/year', { components: { amount } } );
		}
		return translate( 'Renews at {{amount/}} every %(years)d years', {
			args: { years: months / 12 },
			components: { amount },
		} );
	} )();

	// Email as today's line items show it: its offer, and its mailboxes (the
	// addresses being set up, or how many a renewal covers).
	const isEmail = isTitanMail( product ) || isGoogleWorkspace( product );
	const offer = isEmail ? getItemIntroductoryOfferDisplay( translate, product ) : null;

	return (
		<CartItem
			icon={ isWpComPlan( product.product_slug ) ? wordpress : getItemIcon( product ) }
			name={
				product.meta ? (
					<BreakAtDots text={ `${ product.product_name }: ${ product.meta }` } />
				) : (
					product.product_name
				)
			}
			was={ regular > price ? formatPrice( regular, currency ) : undefined }
			price={ formatPrice( price, currency ) }
			line={ line }
			remove={ remove }
			note={ offer?.text }
			select={
				canPickTerm && (
					<TermSelect
						product={ product }
						variants={ variants }
						label={ String(
							translate( 'Billing term for %(product)s', {
								args: { product: product.product_name },
							} )
						) }
						optionLabel={ ( variant ) =>
							translate( '%(length)s, %(price)s', {
								args: {
									length: variant.variantLabel.noun,
									price: formatPrice( variant.priceInteger, currency ),
								},
								comment: 'A billing term in a menu and its price, e.g. "One year, €76"',
							} )
						}
						onChangeSelection={ onChangeSelection }
						isDisabled={ isDisabled }
					/>
				)
			}
		>
			{ isEmail && <EmailMeta product={ product } isRenewal={ !! product.is_renewal } /> }
			{ /* What the quantity buys (extra storage, members, pages), as today's line items say it. */ }
			{ hasQuantityBreakdown( product ) && (
				<div className="checkout-redesign-cart-cards__item-line">
					<span>
						<LineItemSublabelAndPrice product={ product } />
					</span>
				</div>
			) }
		</CartItem>
	);
}
