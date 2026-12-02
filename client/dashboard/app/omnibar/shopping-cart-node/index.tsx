import { useShoppingCart } from '@automattic/shopping-cart';
import { Popover } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Icon, cart } from '@wordpress/icons';
import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { useAnalytics } from '../../analytics';
import type { Site } from '@automattic/api-core';
import type { OmnibarNode } from '@automattic/omnibar';

import './style.scss';

const ShoppingCartNodePanel = lazy(
	() => import( /* webpackChunkName: "async-omnibar-shopping-cart-panel" */ './panel' )
);

function ShoppingCartPanel( {
	siteId,
	siteSlug,
	anchor,
	onClose,
}: {
	siteId: number;
	siteSlug: string;
	anchor: HTMLElement;
	onClose: () => void;
} ) {
	return (
		<Popover
			className="omnibar__cart-popover"
			anchor={ anchor }
			placement="bottom-end"
			offset={ 0 }
			onClose={ onClose }
			onFocusOutside={ () => {
				const omnibar = document.getElementById( 'wpcom-omnibar' );
				if ( ! omnibar?.contains( document.activeElement ) ) {
					onClose();
				}
			} }
		>
			<Suspense fallback={ null }>
				<ShoppingCartNodePanel siteId={ siteId } siteSlug={ siteSlug } onClose={ onClose } />
			</Suspense>
		</Popover>
	);
}

export function useShoppingCartNode( { site }: { site?: Site } ): {
	node?: OmnibarNode;
	panel?: React.ReactNode;
} {
	const { recordTracksEvent } = useAnalytics();
	const { responseCart, reloadFromServer } = useShoppingCart( site?.ID );
	const [ isOpen, setIsOpen ] = useState( false );
	const [ anchor, setAnchor ] = useState< HTMLElement | null >( null );
	const hasProducts = responseCart.products.length > 0;

	const anchorRef = useCallback( ( icon: HTMLSpanElement | null ) => {
		setAnchor( icon?.closest( 'button' ) ?? null );
	}, [] );

	useEffect( () => {
		if ( hasProducts ) {
			recordTracksEvent( 'calypso_masterbar_cart_shown' );
		} else {
			setIsOpen( false );
		}
	}, [ hasProducts, recordTracksEvent ] );

	if ( ! hasProducts || ! site ) {
		return {};
	}

	return {
		node: {
			id: 'shopping-cart',
			className: 'omnibar__cart',
			label: __( 'My shopping cart' ),
			icon: (
				<span ref={ anchorRef } className="omnibar__cart-icon">
					<Icon icon={ cart } />
				</span>
			),
			onClick: () => {
				if ( ! isOpen ) {
					recordTracksEvent( 'calypso_masterbar_cart_open' );
					reloadFromServer().catch( () => {} );
				}
				setIsOpen( ! isOpen );
			},
		},
		panel: isOpen && anchor && (
			<ShoppingCartPanel
				siteId={ site.ID }
				siteSlug={ site.slug }
				anchor={ anchor }
				onClose={ () => setIsOpen( false ) }
			/>
		),
	};
}
