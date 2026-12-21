import { useShoppingCart } from '@automattic/shopping-cart';
import { useEffect, useRef } from 'react';
import { useCalypsoCheckoutNotices } from './calypso-checkout-notices';
import { getNoticeIdForMessage } from './src/components/cart-messages';
import useCartKey from './use-cart-key';

/**
 * Removes the cart's error notices (see `CartMessages`) and clears its
 * messages when the page that renders it goes away, so they don't stay on
 * the next page.
 */
export default function CartMessageCleanup(): null {
	const cartKey = useCartKey();
	const { clearMessages, responseCart } = useShoppingCart( cartKey );
	const { removeNotice } = useCalypsoCheckoutNotices();
	const removeNoticeRef = useRef( removeNotice );
	const noticeIds = useRef( new Set< string >() );
	const clearMessagesCallbacks = useRef( new Set< typeof clearMessages >() );

	useEffect( () => {
		removeNoticeRef.current = removeNotice;
	}, [ removeNotice ] );

	useEffect( () => {
		clearMessagesCallbacks.current.add( clearMessages );
	}, [ clearMessages ] );

	useEffect( () => {
		const errors = [
			...( responseCart.messages?.errors ?? [] ),
			...( responseCart.messages?.persistent_errors ?? [] ),
		];

		errors.forEach( ( message ) => noticeIds.current.add( getNoticeIdForMessage( message ) ) );
	}, [ responseCart.messages ] );

	useEffect( () => {
		const currentNoticeIds = noticeIds.current;
		const currentClearMessagesCallbacks = clearMessagesCallbacks.current;

		return () => {
			currentNoticeIds.forEach( ( noticeId ) => {
				removeNoticeRef.current( noticeId );
			} );

			currentClearMessagesCallbacks.forEach( ( clearMessagesCallback ) => {
				void clearMessagesCallback().catch( () => undefined );
			} );
		};
	}, [] );

	return null;
}
