import { FormStatus, useFormStatus } from '@automattic/composite-checkout';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useId, useRef, useState } from 'react';
import { useCheckoutSignupFlow } from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import { useDispatch } from 'calypso/state';
import { removeNotice } from 'calypso/state/notices/actions';
import { Reveal } from './reveal';
import type { CouponStatus } from '@automattic/shopping-cart';
import type { CouponFieldStateProps } from 'calypso/my-sites/checkout/src/hooks/use-coupon-field-state';

/**
 * "Have a coupon?" under the summary's totals: the link opens one
 * field with its × and Apply inside it. The × clears what's typed, or closes
 * the field when it's empty; Escape, or leaving it empty, closes it too. A
 * code that doesn't apply stays in the field, with why under it. An applied
 * code shows in the totals instead.
 */
export function SummaryCoupon( {
	isCouponFieldVisible,
	setCouponFieldVisible,
	isPurchaseFree,
	couponStatus,
	couponFieldStateProps,
}: {
	isCouponFieldVisible: boolean;
	setCouponFieldVisible: ( visible: boolean ) => void;
	isPurchaseFree: boolean;
	couponStatus: CouponStatus;
	couponFieldStateProps: CouponFieldStateProps;
} ) {
	const translate = useTranslate();
	const { formStatus } = useFormStatus();
	const {
		couponFieldValue,
		setCouponFieldValue,
		isFreshOrEdited,
		setIsFreshOrEdited,
		handleCouponSubmit,
	} = couponFieldStateProps;
	const errorId = useId();
	const inputRef = useRef< HTMLInputElement >( null );
	const [ triedCode, setTriedCode ] = useState( '' );

	useEffect( () => {
		if ( couponStatus === 'applied' ) {
			setCouponFieldValue( '' );
			setCouponFieldVisible( false );
		}
	}, [ couponStatus, setCouponFieldValue, setCouponFieldVisible ] );

	// The field says when a code doesn't apply and the totals show one that
	// does; the cart's own coupon notice would only repeat it.
	const reduxDispatch = useDispatch();
	const signupFlow = useCheckoutSignupFlow();
	useEffect( () => {
		if ( couponStatus !== 'applied' && couponStatus !== 'rejected' ) {
			return;
		}
		const timer = window.setTimeout( () => reduxDispatch( removeNotice( 'coupon-message' ) ) );
		return () => window.clearTimeout( timer );
	}, [ couponStatus, reduxDispatch ] );

	// An affiliate flow's coupon is already applied, so there's no field.
	const isAffiliateFlow = !! signupFlow?.affiliateFlow;
	if ( isPurchaseFree || couponStatus === 'applied' || isAffiliateFlow ) {
		return null;
	}

	const isPending = couponStatus === 'pending';
	const hasError = couponStatus === 'rejected' && ! isFreshOrEdited;
	const isEmpty = ! couponFieldValue.trim();
	const close = () => {
		setCouponFieldValue( '' );
		setIsFreshOrEdited( true );
		setCouponFieldVisible( false );
	};

	return (
		<div className="checkout-redesign-coupon">
			{ ! isCouponFieldVisible && (
				<button
					type="button"
					className="checkout-redesign-coupon__link"
					onClick={ () => setCouponFieldVisible( true ) }
				>
					{ translate( 'Have a coupon?' ) }
				</button>
			) }
			<Reveal show={ isCouponFieldVisible }>
				<form
					className="checkout-redesign-coupon__field"
					data-error={ hasError || undefined }
					onSubmit={ ( event ) => {
						event.preventDefault();
						if ( isEmpty || isPending ) {
							return;
						}
						setTriedCode( couponFieldValue.trim().toUpperCase() );
						setIsFreshOrEdited( false );
						handleCouponSubmit();
					} }
				>
					<input
						ref={ inputRef }
						type="text"
						// The field opens because the link was pressed, so typing can start straight away.
						// eslint-disable-next-line jsx-a11y/no-autofocus
						autoFocus
						autoComplete="off"
						spellCheck={ false }
						placeholder={ String( translate( 'Coupon code' ) ) }
						aria-label={ String( translate( 'Coupon code' ) ) }
						aria-invalid={ hasError || undefined }
						aria-describedby={ hasError ? errorId : undefined }
						value={ couponFieldValue }
						disabled={ formStatus !== FormStatus.READY && ! isPending }
						onChange={ ( event ) => {
							setIsFreshOrEdited( true );
							setCouponFieldValue( event.target.value );
						} }
						onKeyDown={ ( event ) => event.key === 'Escape' && close() }
						onBlur={ () => isEmpty && window.setTimeout( close, 120 ) }
					/>
					<button
						type="button"
						className="checkout-redesign-coupon__clear"
						aria-label={
							isEmpty ? String( translate( 'Close' ) ) : String( translate( 'Clear coupon code' ) )
						}
						onMouseDown={ ( event ) => event.preventDefault() }
						onClick={ () => {
							if ( isEmpty ) {
								close();
								return;
							}
							setCouponFieldValue( '' );
							setIsFreshOrEdited( true );
							inputRef.current?.focus();
						} }
					>
						<CloseMark />
					</button>
					<button
						type="submit"
						className="checkout-redesign-coupon__apply"
						disabled={ isEmpty || isPending }
					>
						{ isPending ? translate( 'Applying…' ) : translate( 'Apply' ) }
					</button>
				</form>
				{ hasError && (
					<p id={ errorId } className="checkout-redesign-coupon__error" role="alert">
						{ translate( "%(code)s isn't a valid coupon code. Check it and try again.", {
							args: { code: triedCode },
						} ) }
					</p>
				) }
			</Reveal>
		</div>
	);
}

/** The design's thin 16px ×. */
function CloseMark() {
	return (
		<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
			<path
				d="M4.5 4.5l7 7M11.5 4.5l-7 7"
				stroke="currentColor"
				strokeWidth="1.5"
				strokeLinecap="round"
			/>
		</svg>
	);
}
