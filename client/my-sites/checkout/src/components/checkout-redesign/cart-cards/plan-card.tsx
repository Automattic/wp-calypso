import { hasUpgradeCredit, UpgradeCreditInformation } from '@automattic/wpcom-checkout';
import { Button, Notice, __experimentalVStack as VStack } from '@wordpress/components';
import { wordpress } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import { useLayoutEffect, useRef, useState } from 'react';
import { useGetProductVariants } from 'calypso/my-sites/checkout/src/hooks/product-variants';
import { termPickPendingStore } from 'calypso/my-sites/checkout/src/lib/checkout-stores';
import { useCheckoutRedesignIdeas } from '../ideas-context';
import { Reveal } from '../reveal';
import { Tick } from '../tick';
import { CartCard, ProductTile } from './item';
import { PlanExtras } from './plan-extras';
import { formatPrice, getMonthlyPrice, getRenewalPrice, getSavingPercent } from './prices';
import { TermSelect } from './term-select';
import type { OnChangeItemVariant, WPCOMProductVariant } from '../../item-variation-picker';
import type { ResponseCartProduct } from '@automattic/shopping-cart';
import type { ReactNode } from 'react';

/**
 * A new plan: its name and what it costs today, what it renews at, every term
 * as a radio with its price by the month and saving, and today's two-year
 * offer under them. With `hasPlanTermMenu`, the terms are a menu like a domain's,
 * with the chosen one's saving beside it. With `isInSummary`, it's a row of the
 * summary's own card: no box or tile. With `hasPlanExtras`, what it includes is
 * listed last.
 */
export function PlanCard( {
	product,
	hasDomainInCart,
	onChangeSelection,
	remove,
	isDisabled,
	isInSummary = false,
}: {
	product: ResponseCartProduct;
	hasDomainInCart: boolean;
	onChangeSelection?: OnChangeItemVariant;
	remove?: ReactNode;
	isDisabled: boolean;
	isInSummary?: boolean;
} ) {
	const translate = useTranslate();
	const { hasPlanTermMenu, hasPlanExtras } = useCheckoutRedesignIdeas();
	const variants = useGetProductVariants( product );
	const current = variants.find( ( variant ) => variant.productId === product.product_id );
	const monthly = variants.find( ( variant ) => variant.termIntervalInMonths === 1 );
	const yearly = variants.find( ( variant ) => variant.termIntervalInMonths === 12 );
	const twoYears = variants.find( ( variant ) => variant.termIntervalInMonths === 24 );
	const currency = product.currency;
	const pick = ( variant: WPCOMProductVariant ) =>
		onChangeSelection?.( product.uuid, variant.productSlug, variant.productId, variant.volume );

	// The shopper's pick shows as chosen at once. Picked while the cart is
	// still updating, it's sent when the update settles, so the last pick wins.
	// (Sent before paint, so Pay doesn't show the in-between total as ready.)
	const [ chosen, setChosen ] = useState< WPCOMProductVariant | null >( null );
	const sentProductId = useRef< number | null >( null );
	// Whether an update has run since the pick was sent: if it settles without
	// the pick, the cart turned it down, and the card goes back to the cart's term.
	const hasUpdatedSinceSend = useRef( false );
	const choose = ( variant: WPCOMProductVariant ) => {
		setChosen( variant );
		if ( ! isDisabled ) {
			sentProductId.current = variant.productId;
			hasUpdatedSinceSend.current = false;
			pick( variant );
		}
	};
	useLayoutEffect( () => {
		if ( isDisabled ) {
			hasUpdatedSinceSend.current = true;
			return;
		}
		if ( ! chosen ) {
			return;
		}
		if ( chosen.productId === product.product_id ) {
			setChosen( null );
			sentProductId.current = null;
		} else if ( chosen.productId !== sentProductId.current ) {
			sentProductId.current = chosen.productId;
			hasUpdatedSinceSend.current = false;
			pick( chosen );
		} else if ( hasUpdatedSinceSend.current ) {
			setChosen( null );
			sentProductId.current = null;
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps -- `pick` changes every render.
	}, [ isDisabled, chosen, product.product_id ] );
	useLayoutEffect( () => {
		termPickPendingStore.set( !! chosen && chosen.productId !== product.product_id );
	}, [ chosen, product.product_id ] );
	useLayoutEffect( () => () => termPickPendingStore.set( false ), [] );

	const shown = chosen ?? current;
	const shownSaving = shown ? getSavingPercent( shown, variants[ 0 ] ) : 0;
	const twoYearSaving = current && twoYears ? getSavingPercent( twoYears, current ) : 0;
	// The title's price is what this term costs today, as the cart charges it,
	// so the cards add up to the subtotal; the terms below give it by the month.
	// Crossed out: the same term paid monthly, or the plan's own regular price.
	const billedPrice = product.item_subtotal_integer;
	const wasPrice =
		monthly && current && current.termIntervalInMonths > 1
			? monthly.priceBeforeDiscounts * current.termIntervalInMonths
			: product.item_original_cost_integer;

	return (
		<CartCard className={ isInSummary ? 'is-in-summary' : undefined }>
			<div className="checkout-redesign-cart-cards__item-head">
				{ ! isInSummary && <ProductTile icon={ wordpress } /> }
				<div className="checkout-redesign-cart-cards__item-text">
					<div className="checkout-redesign-cart-cards__item-title">
						<span className="checkout-redesign-cart-cards__item-name">
							{ product.product_name }
						</span>
						<span className="checkout-redesign-cart-cards__item-price">
							{ wasPrice > billedPrice && (
								<s className="checkout-redesign-cart-cards__was">
									{ formatPrice( wasPrice, currency ) }
								</s>
							) }
							{ isInSummary ? (
								<Tick value={ formatPrice( billedPrice, currency ) } />
							) : (
								<span>{ formatPrice( billedPrice, currency ) }</span>
							) }
						</span>
					</div>
					<div className="checkout-redesign-cart-cards__item-line">
						<span>{ current && <PlanRenewal variant={ current } currency={ currency } /> }</span>
						{ remove }
					</div>
					{ /* An upgrade's credit from the current plan, as today's line items say it. */ }
					{ hasUpgradeCredit( product ) && (
						<span className="checkout-redesign-cart-cards__deal">
							<UpgradeCreditInformation product={ product } />
						</span>
					) }
				</div>
			</div>

			{ hasPlanTermMenu && variants.length > 1 && onChangeSelection && (
				<div className="checkout-redesign-cart-cards__item-choice">
					<TermSelect
						product={ product }
						variants={ variants }
						selected={ shown }
						label={ String(
							translate( 'Billing term for %(product)s', {
								args: { product: product.product_name },
							} )
						) }
						optionLabel={ ( variant ) =>
							translate( '%(length)s, %(price)s/mo', {
								args: {
									length: variant.variantLabel.noun,
									price: formatPrice( getMonthlyPrice( variant ), currency ),
								},
								comment:
									'A billing term in a menu and its price per month, e.g. "Two years, $3.25/mo"',
							} )
						}
						onChangeSelection={ ( uuid, productSlug, productId ) => {
							const variant = variants.find( ( option ) => option.productId === productId );
							if ( variant ) {
								choose( variant );
							}
						} }
						// Open while the cart updates, as the radios are: a pick in that
						// moment waits for it (`choose`).
						isDisabled={ false }
					/>
					{ shownSaving > 0 && (
						<span className="checkout-redesign-cart-cards__deal">
							{ translate( 'Save %(percent)s%%', { args: { percent: shownSaving } } ) }
						</span>
					) }
				</div>
			) }

			{ ! hasPlanTermMenu && variants.length > 1 && onChangeSelection && (
				<div
					className="checkout-redesign-cart-cards__terms"
					role="radiogroup"
					aria-label={ String( translate( 'Billing period' ) ) }
				>
					{ variants.map( ( variant ) => {
						const saving = getSavingPercent( variant, variants[ 0 ] );
						const isSelected = variant.productId === ( chosen ?? current )?.productId;
						return (
							<label
								key={ variant.productSlug }
								className="checkout-redesign-cart-cards__term"
								data-selected={ isSelected || undefined }
							>
								<input
									type="radio"
									name={ `checkout-redesign-term-${ product.uuid }` }
									checked={ isSelected }
									// Focusable while the cart updates, so a keyboard user keeps
									// their place; a pick in that moment waits for it (`choose`).
									aria-disabled={ isDisabled || undefined }
									onChange={ () => choose( variant ) }
								/>
								<span className="checkout-redesign-cart-cards__term-label">
									<TermLabel months={ variant.termIntervalInMonths } />
								</span>
								<span className="checkout-redesign-cart-cards__term-saving">
									{ saving > 0 && (
										<span className="checkout-redesign-cart-cards__save-tag">
											{ translate( 'Save %(percent)s%%', { args: { percent: saving } } ) }
										</span>
									) }
								</span>
								<span className="checkout-redesign-cart-cards__term-price">
									<PerMonth price={ formatPrice( getMonthlyPrice( variant ), currency ) } />
								</span>
							</label>
						);
					} ) }
				</div>
			) }

			<Reveal
				show={
					!! (
						onChangeSelection &&
						current?.termIntervalInMonths === 1 &&
						hasDomainInCart &&
						yearly
					)
				}
				gap={ 16 }
			>
				<Notice status="warning" isDismissible={ false }>
					<VStack spacing={ 2 } alignment="flex-start">
						<span>{ translate( 'Free domain for the first year with an annual plan.' ) }</span>
						<Button
							__next40pxDefaultSize
							variant="link"
							disabled={ isDisabled }
							onClick={ () => yearly && pick( yearly ) }
						>
							{ translate( 'Switch to 1 year' ) }
						</Button>
					</VStack>
				</Notice>
			</Reveal>

			<Reveal
				show={
					!! (
						onChangeSelection &&
						current?.termIntervalInMonths === 12 &&
						twoYears &&
						twoYearSaving > 0
					)
				}
				gap={ 16 }
			>
				<div className="checkout-redesign-cart-cards__nudge">
					<TagMark />
					<span>
						{ translate( '{{strong}}Save %(percent)s%% extra{{/strong}} by paying for two years', {
							args: { percent: twoYearSaving },
							components: { strong: <strong /> },
						} ) }
					</span>
					<Button
						__next40pxDefaultSize
						variant="link"
						disabled={ isDisabled }
						onClick={ () => twoYears && pick( twoYears ) }
						aria-label={ String( translate( 'Switch to a two-year plan' ) ) }
					>
						{ translate( 'Switch' ) }
					</Button>
				</div>
			</Reveal>

			{ hasPlanExtras && <PlanExtras product={ product } /> }
		</CartCard>
	);
}

function PlanRenewal( { variant, currency }: { variant: WPCOMProductVariant; currency: string } ) {
	const translate = useTranslate();
	const price = <strong>{ formatPrice( getRenewalPrice( variant ), currency ) }</strong>;
	if ( variant.termIntervalInMonths === 1 ) {
		return <>{ translate( 'Renews at {{price/}}/month', { components: { price } } ) }</>;
	}
	if ( variant.termIntervalInMonths === 12 ) {
		return <>{ translate( 'Renews at {{price/}}/year', { components: { price } } ) }</>;
	}
	return (
		<>
			{ translate( 'Renews at {{price/}} every %(years)d years', {
				args: { years: variant.termIntervalInMonths / 12 },
				components: { price },
			} ) }
		</>
	);
}

/** "€4 /mo": the price dark, "/mo" lighter beside it. */
function PerMonth( { price }: { price: string } ) {
	const translate = useTranslate();
	return (
		<span className="checkout-redesign-cart-cards__per-month">
			{ translate( '{{price/}}{{per}}/mo{{/per}}', {
				components: {
					price: <span>{ price }</span>,
					per: <span className="checkout-redesign-cart-cards__per" />,
				},
				comment: 'A price per month, e.g. "$4 /mo"',
			} ) }
		</span>
	);
}

/** A term as the design names it: "Monthly", "1 year", "2 years". */
function TermLabel( { months }: { months: number } ) {
	const translate = useTranslate();
	if ( months === 1 ) {
		return <>{ translate( 'Monthly' ) }</>;
	}
	const years = Math.round( months / 12 );
	return (
		<>{ translate( '%(years)d year', '%(years)d years', { count: years, args: { years } } ) }</>
	);
}

/** An outline price tag: @wordpress/icons' tag is filled. */
function TagMark() {
	return (
		<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
			<path
				d="M8.6 2.5H13.5V7.4L7.4 13.5 2.5 8.6Z"
				stroke="currentColor"
				strokeWidth="1.4"
				strokeLinejoin="round"
			/>
			<circle cx="10.75" cy="5.25" r="1" fill="currentColor" />
		</svg>
	);
}
