import {
	CheckoutErrorBoundary,
	FormStatus,
	useAllPaymentMethods,
	useArePaymentMethodsLoading,
	useAvailablePaymentMethodIds,
	useFormStatus,
	usePaymentMethodId,
} from '@automattic/composite-checkout';
import { translateCheckoutPaymentMethodToTracksPaymentMethod } from '@automattic/wpcom-checkout';
import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useRef, useState } from 'react';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { logStashEvent } from '../../lib/analytics';
import { Reveal } from './reveal';
import { SavedCardContent, SavedCardEdit, SavedCardRemove } from './saved-card';
import type { CheckoutPageErrorCallback, PaymentMethod } from '@automattic/composite-checkout';
import type { CheckoutPaymentMethodSlug } from '@automattic/wpcom-checkout';
import type { ReactNode } from 'react';

const isSavedMethod = ( method: PaymentMethod ) => method.id.startsWith( 'existing' );

/**
 * Offered whatever the shopper's country. These stay first and still; the
 * methods a country adds (Bancontact, iDEAL, BLIK) join after them, so a
 * change of country never moves the ways most people pay.
 */
const EVERYWHERE = [
	'card',
	'apple-pay',
	'google-pay',
	'stripe-wallet',
	'paypal-js',
	'paypal-express',
];
const LEAVE_MS = 250;

/**
 * The methods in that order, plus any the cart just dropped, kept a moment
 * longer so they can fade out instead of vanishing. Methods that arrive after
 * the first render are marked so they can fade in.
 */
function useMethodsInPlace( methods: PaymentMethod[] ) {
	const ordered = [
		...methods.filter( ( method ) => EVERYWHERE.includes( method.id ) ),
		...methods.filter( ( method ) => ! EVERYWHERE.includes( method.id ) ),
	];
	const firstIds = useRef< Set< string > | null >( null );
	if ( firstIds.current === null && ordered.length ) {
		firstIds.current = new Set( ordered.map( ( method ) => method.id ) );
	}
	const [ leaving, setLeaving ] = useState< PaymentMethod[] >( [] );
	const last = useRef( ordered );
	const ids = ordered.map( ( method ) => method.id ).join( ',' );
	useEffect( () => {
		const gone = last.current.filter(
			( method ) => ! ordered.some( ( current ) => current.id === method.id )
		);
		last.current = ordered;
		if ( gone.length ) {
			setLeaving( ( current ) => [
				...current.filter( ( method ) => ! gone.some( ( left ) => left.id === method.id ) ),
				...gone,
			] );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps -- `ids` stands for `ordered`.
	}, [ ids ] );
	// Whatever is leaving goes once it has faded, however often the list
	// changed meanwhile (the wallets settle just after a country change).
	useEffect( () => {
		if ( ! leaving.length ) {
			return;
		}
		const timer = window.setTimeout( () => setLeaving( [] ), LEAVE_MS );
		return () => window.clearTimeout( timer );
	}, [ leaving ] );
	return [
		...ordered.map( ( method ) => ( {
			method,
			// Only a country's own methods grow in: the ones offered everywhere
			// (PayPal, the wallets) load a moment late anyway, in their place.
			isNew:
				! EVERYWHERE.includes( method.id ) &&
				firstIds.current !== null &&
				! firstIds.current.has( method.id ),
			isLeaving: false,
		} ) ),
		...leaving
			.filter( ( method ) => ! ordered.some( ( current ) => current.id === method.id ) )
			.map( ( method ) => ( { method, isNew: false, isLeaving: true } ) ),
	];
}

function CardMark() {
	return (
		<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden fill="none">
			<path
				d="M3.75 7c0-.69.56-1.25 1.25-1.25h14c.69 0 1.25.56 1.25 1.25v10c0 .69-.56 1.25-1.25 1.25H5c-.69 0-1.25-.56-1.25-1.25V7Z"
				stroke="currentColor"
				strokeWidth="1.5"
			/>
			<path d="M4.25 10.25h16v1.5h-16v-1.5Z" fill="currentColor" stroke="currentColor" />
		</svg>
	);
}

/**
 * The payment methods as tiles in a row, with the chosen method's fields
 * underneath, as Stripe's Payment Element lays them out. Saved cards come
 * first, as wide tiles. Each method's label and fields are its own; only the
 * card tile is drawn here, as a card mark over "Card".
 */
export function PaymentTabs( {
	isList = false,
	hasSavedInList = false,
	onPageLoadError,
	waitForPaymentMethodIds = [],
}: {
	isList?: boolean;
	/** In the list, saved cards are its first rows, each with Edit and Remove, instead of boxes above it. */
	hasSavedInList?: boolean;
	/** As checkout's own list: a method that fails to load is reported, and the others still show. */
	onPageLoadError?: CheckoutPageErrorCallback;
	/** As checkout's own list: wait for these (the wallets) before anything can be picked. */
	waitForPaymentMethodIds?: string[];
} ) {
	const translate = useTranslate();
	const allMethods = useAllPaymentMethods();
	const availableIds = useAvailablePaymentMethodIds();
	const [ selectedId, setSelectedId ] = usePaymentMethodId();
	const { formStatus } = useFormStatus();
	const areMethodsLoading = useArePaymentMethodsLoading( waitForPaymentMethodIds );
	const isDisabled = formStatus !== FormStatus.READY || areMethodsLoading;
	const guard = ( method: PaymentMethod, node: ReactNode ) => (
		<CheckoutErrorBoundary
			errorMessage={ translate( 'There was a problem with the payment method: %s', {
				args: [ method.id ],
			} ) }
			onError={ ( error: Error ) => onPageLoadError?.( 'payment_method_load', error ) }
		>
			{ node }
		</CheckoutErrorBoundary>
	);

	const methods = allMethods.filter( ( method ) => availableIds.includes( method.id ) );
	const saved = methods.filter( isSavedMethod );
	const tiles = useMethodsInPlace( methods.filter( ( method ) => ! isSavedMethod( method ) ) );
	const selected = methods.find( ( method ) => method.id === selectedId );
	const cardMethod = methods.find( ( method ) => method.id === 'card' );

	const pick = ( id: string ) => {
		if ( id === selectedId ) {
			return;
		}
		// The same events as checkout's own list (`handlePaymentMethodChanged`).
		logStashEvent( 'payment_method_select', { newMethodId: id }, 'info' );
		recordTracksEvent(
			'calypso_checkout_switch_to_' +
				translateCheckoutPaymentMethodToTracksPaymentMethod( id as CheckoutPaymentMethodSlug )
		);
		setSelectedId( id );
	};

	const tileContent = ( method: PaymentMethod ): ReactNode =>
		method.id === 'card' ? (
			<>
				<span className="checkout-redesign-payment-tabs__mark">
					<CardMark />
				</span>
				<span className="checkout-redesign-payment-tabs__name">
					{ saved.length ? translate( 'New card' ) : translate( 'Card' ) }
				</span>
			</>
		) : (
			guard(
				method,
				<span className="checkout-redesign-payment-tabs__label">{ method.label }</span>
			)
		);

	const savedTiles = saved.map( ( method ) => (
		<div key={ method.id } className="checkout-redesign-payment-tabs__saved">
			<button
				type="button"
				role="radio"
				aria-checked={ method.id === selectedId }
				aria-label={ method.getAriaLabel( ( text: string ) => text ) }
				disabled={ isDisabled }
				className="checkout-redesign-payment-tabs__tile is-saved"
				onClick={ () => pick( method.id ) }
			>
				<SavedCardContent method={ method } />
			</button>
			<SavedCardEdit method={ method } />
		</div>
	) );

	// Phones: a saved card keeps its own box, as on wide screens, and the other
	// ways to pay are one list under it.
	if ( isList ) {
		const nameOf = ( method: PaymentMethod ): ReactNode => {
			if ( method.id !== 'card' ) {
				return guard( method, method.label );
			}
			return saved.length ? translate( 'New card' ) : translate( 'Card' );
		};
		return (
			<div
				className="checkout-redesign-payment-list-group"
				role="radiogroup"
				aria-label={ String( translate( 'Payment method' ) ) }
				aria-busy={ areMethodsLoading || undefined }
			>
				{ ! hasSavedInList && savedTiles }
				<div className="checkout-redesign-payment-list">
					{ hasSavedInList &&
						saved.map( ( method ) => (
							<div
								key={ method.id }
								className="checkout-redesign-payment-list__row is-saved"
								data-selected={ method.id === selectedId || undefined }
							>
								<label className="checkout-redesign-payment-list__option">
									<input
										type="radio"
										name="checkout-redesign-payment-method"
										checked={ method.id === selectedId }
										disabled={ isDisabled }
										aria-label={ method.getAriaLabel( ( text: string ) => text ) }
										onChange={ () => pick( method.id ) }
									/>
									<span className="checkout-redesign-payment-list__name">
										<SavedCardContent method={ method } />
									</span>
								</label>
								<div className="checkout-redesign-payment-list__actions">
									<SavedCardEdit method={ method } />
									<SavedCardRemove method={ method } isDisabled={ isDisabled } />
								</div>
							</div>
						) ) }
					{ tiles.map( ( { method, isNew, isLeaving } ) => {
						const isSelected = method.id === selectedId && ! isLeaving;
						return (
							<Reveal key={ method.id } show={ ! isLeaving } appear={ isNew }>
								<div
									className="checkout-redesign-payment-list__row"
									data-selected={ isSelected || undefined }
								>
									<label className="checkout-redesign-payment-list__option">
										<input
											type="radio"
											name="checkout-redesign-payment-method"
											checked={ isSelected }
											disabled={ isDisabled || isLeaving }
											aria-label={ method.getAriaLabel( ( text: string ) => text ) }
											onChange={ () => pick( method.id ) }
										/>
										<span className="checkout-redesign-payment-list__name">
											{ nameOf( method ) }
										</span>
									</label>
									{ method.id === 'card' && cardMethod?.activeContent && (
										<Reveal show={ isSelected }>
											<div className="checkout-redesign-payment-list__fields is-card">
												{ guard( cardMethod, cardMethod.activeContent ) }
											</div>
										</Reveal>
									) }
									{ method.id !== 'card' && isSelected && method.activeContent && (
										<div className="checkout-redesign-payment-list__fields">
											{ guard( method, method.activeContent ) }
										</div>
									) }
								</div>
							</Reveal>
						);
					} ) }
				</div>
			</div>
		);
	}

	return (
		<div className="checkout-redesign-payment-tabs">
			<div
				className="checkout-redesign-payment-tabs__group"
				role="radiogroup"
				aria-label={ String( translate( 'Payment method' ) ) }
				aria-busy={ areMethodsLoading || undefined }
			>
				{ savedTiles }
				{ /* "New card" beside a saved card, even when it's the only other way to pay. */ }
				{ ( tiles.length > 1 || saved.length > 0 ) && (
					<div className="checkout-redesign-payment-tabs__tiles">
						{ tiles.map( ( { method, isNew, isLeaving } ) => (
							<button
								key={ method.id }
								type="button"
								role="radio"
								aria-checked={ method.id === selectedId && ! isLeaving }
								aria-label={ method.getAriaLabel( ( text: string ) => text ) }
								aria-hidden={ isLeaving || undefined }
								disabled={ isDisabled || isLeaving }
								className={ clsx( 'checkout-redesign-payment-tabs__tile', {
									'is-arriving': isNew,
									'is-leaving': isLeaving,
								} ) }
								onClick={ () => pick( method.id ) }
							>
								{ tileContent( method ) }
							</button>
						) ) }
					</div>
				) }
			</div>
			{ cardMethod?.activeContent && (
				<Reveal show={ selected?.id === 'card' } gap={ 16 }>
					<div className="checkout-redesign-payment-tabs__fields is-card">
						{ guard( cardMethod, cardMethod.activeContent ) }
					</div>
				</Reveal>
			) }
			{ selected && selected.id !== 'card' && selected.activeContent && (
				<div key={ selected.id } className="checkout-redesign-payment-tabs__fields">
					{ guard( selected, selected.activeContent ) }
				</div>
			) }
		</div>
	);
}
