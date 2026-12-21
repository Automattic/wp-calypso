import page from '@automattic/calypso-router';
import { Button } from '@automattic/components';
import {
	__experimentalDropdownContentWrapper as DropdownContentWrapper,
	Dropdown,
} from '@wordpress/components';
import { Icon } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import { useContext } from 'react';
import {
	A4A_MARKETPLACE_CHECKOUT_LINK,
	A4A_PAYMENT_METHODS_ADD_LINK,
} from 'calypso/a8c-for-agencies/components/sidebar-menu/lib/constants';
import usePaymentMethod from '../../purchases/payment-methods/hooks/use-payment-method';
import { MarketplaceTypeContext } from '../context';
import { MARKETPLACE_TYPE_REFERRAL } from '../hoc/with-marketplace-type';
import ShoppingCartIcon from './shopping-cart-icon';
import ShoppingCartMenu from './shopping-cart-menu';
import type { ShoppingCartItem } from '../types';

import './style.scss';

type Props = {
	onCheckout: () => void;
	onRemoveItem: ( item: ShoppingCartItem ) => void;
	onSetItemQuantity?: ( item: ShoppingCartItem, quantity: number ) => void;
	items: ShoppingCartItem[];
	showCart: boolean;
	setShowCart: ( state: boolean ) => void;
	toggleCart: () => void;
};

export const CART_URL_HASH_FRAGMENT = '#cart';

export default function ShoppingCart( {
	onCheckout,
	onRemoveItem,
	onSetItemQuantity,
	items,
	showCart,
	setShowCart,
	toggleCart,
}: Props ) {
	const translate = useTranslate();
	const { paymentMethodRequired } = usePaymentMethod();

	const { marketplaceType } = useContext( MarketplaceTypeContext );
	const isAutomatedReferrals = marketplaceType === MARKETPLACE_TYPE_REFERRAL;

	const handleOnCheckout = () => {
		if ( paymentMethodRequired && ! isAutomatedReferrals ) {
			page( `${ A4A_PAYMENT_METHODS_ADD_LINK }?return=${ A4A_MARKETPLACE_CHECKOUT_LINK }` );
			return;
		}
		onCheckout();
	};

	const closeCart = () => {
		setShowCart( false );
		window.history.replaceState( null, '', window.location.pathname + window.location.search );
	};

	return (
		<Dropdown
			className="shopping-cart"
			open={ showCart }
			onClose={ closeCart }
			expandOnMobile
			headerTitle={ translate( 'Your cart' ) }
			popoverProps={ { noArrow: false, offset: 24 } }
			renderToggle={ () => (
				<Button className="shopping-cart__button" onClick={ toggleCart } borderless>
					<Icon className="shopping-cart__button-icon" icon={ <ShoppingCartIcon /> } />

					{ items.length > 0 && (
						<span className="shopping-cart__button-badge">{ items.length }</span>
					) }
				</Button>
			) }
			renderContent={ () => (
				<DropdownContentWrapper paddingSize="none">
					<ShoppingCartMenu
						onClose={ closeCart }
						items={ items }
						onCheckout={ handleOnCheckout }
						onRemoveItem={ onRemoveItem }
						onSetItemQuantity={ onSetItemQuantity }
					/>
				</DropdownContentWrapper>
			) }
		/>
	);
}
