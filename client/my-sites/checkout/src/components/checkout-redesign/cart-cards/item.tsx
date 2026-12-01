import { CheckoutModal } from '@automattic/composite-checkout';
import { Icon } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { Fragment, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ReactElement, ReactNode } from 'react';

/** The 40px tile beside an item's name that says what kind of product it is. */
export function ProductTile( { icon }: { icon: ReactElement } ) {
	return (
		<span className="checkout-redesign-cart-cards__tile" aria-hidden>
			<Icon icon={ icon } size={ 20 } />
		</span>
	);
}

/** A card of items, with a rule between them. */
export function CartCard( { children }: { children: ReactNode } ) {
	return <div className="checkout-redesign-cart-cards__card">{ children }</div>;
}

/**
 * One item: name and price on the first line, one line about it under them
 * (what it renews at, or that it's paid once) with Remove on its right, then
 * any choice (a dropdown) with a note and a hint about its prices beside it.
 * Without a choice, the note and anything else about the item go under its name.
 */
export function CartItem( {
	icon,
	name,
	price,
	was,
	line,
	remove,
	select,
	note,
	hint,
	children,
}: {
	icon: ReactElement;
	name: ReactNode;
	price: ReactNode;
	was?: ReactNode;
	line?: ReactNode;
	remove?: ReactNode;
	select?: ReactNode;
	note?: ReactNode;
	/** Beside the choice: how to read the prices in it. */
	hint?: ReactNode;
	children?: ReactNode;
} ) {
	return (
		<div className="checkout-redesign-cart-cards__item">
			<div className="checkout-redesign-cart-cards__item-head">
				<ProductTile icon={ icon } />
				<div className="checkout-redesign-cart-cards__item-text">
					<div className="checkout-redesign-cart-cards__item-title">
						<span className="checkout-redesign-cart-cards__item-name">{ name }</span>
						<span className="checkout-redesign-cart-cards__item-price">
							{ was && <s className="checkout-redesign-cart-cards__was">{ was }</s> }
							<span>{ price }</span>
						</span>
					</div>
					{ ( line || remove ) && (
						<div className="checkout-redesign-cart-cards__item-line">
							<span>{ line }</span>
							{ remove }
						</div>
					) }
					{ ! select && note && (
						<span className="checkout-redesign-cart-cards__deal">{ note }</span>
					) }
					{ children }
				</div>
			</div>
			{ select && (
				<div className="checkout-redesign-cart-cards__item-choice">
					{ select }
					{ ( note || hint ) && (
						// Says where the free year went once the cart has updated.
						<span className="checkout-redesign-cart-cards__choice-notes" aria-live="polite">
							{ note && <span className="checkout-redesign-cart-cards__deal">{ note }</span> }
							{ hint && <span className="checkout-redesign-cart-cards__hint">{ hint }</span> }
						</span>
					) }
				</div>
			) }
		</div>
	);
}

/**
 * Remove, confirmed in a dialog first, as today's checkout does.
 */
export function RemoveLink( {
	name,
	title,
	description,
	onRemove,
	onPress,
	onCancel,
	disabled,
}: {
	name: string;
	/** In place of "Remove <name>?": today's own titles for gifts and renewals. */
	title?: string;
	description: ReactNode;
	onRemove: () => void;
	onPress?: () => void;
	onCancel?: () => void;
	disabled?: boolean;
} ) {
	const translate = useTranslate();
	const [ isConfirming, setIsConfirming ] = useState( false );
	return (
		<>
			<button
				type="button"
				className="checkout-redesign-cart-cards__remove"
				aria-label={ String( translate( 'Remove %(name)s', { args: { name } } ) ) }
				disabled={ disabled }
				onClick={ () => {
					onPress?.();
					setIsConfirming( true );
				} }
			>
				{ translate( 'Remove' ) }
			</button>
			{ /* Drawn in the page's body: inside the summary column it would sit under the form beside it. */ }
			{ createPortal(
				<CheckoutModal
					isVisible={ isConfirming }
					closeModal={ () => setIsConfirming( false ) }
					primaryAction={ onRemove }
					cancelAction={ onCancel }
					secondaryAction={ onCancel }
					primaryButtonCTA={ String( translate( 'Remove' ) ) }
					secondaryButtonCTA={ String( translate( 'Cancel' ) ) }
					title={ title ?? String( translate( 'Remove %(name)s?', { args: { name } } ) ) }
					copy={ description }
				/>,
				document.body
			) }
		</>
	);
}

/**
 * A domain or an address that may not fit its line: it breaks before a dot
 * ("mail" / ".example.com") before it breaks anywhere else, but keeps the last
 * part with its name, so ".com" never sits on a line of its own.
 */
export function BreakAtDots( { text }: { text: string } ) {
	const parts = text.split( '.' );
	return (
		<>
			{ parts.map( ( part, index ) => (
				<Fragment key={ index }>
					{ index > 0 && index < parts.length - 1 && <wbr /> }
					{ index > 0 ? `.${ part }` : part }
				</Fragment>
			) ) }
		</>
	);
}
