import { useMemo } from 'react';
import { useDispatch } from 'calypso/state';
import { createNotice, removeNotice } from 'calypso/state/notices/actions';
import type { CheckoutNotice, CheckoutNotices } from './src/hooks/use-checkout-host';

const NOTICE_STATUSES = {
	error: 'is-error',
	success: 'is-success',
	info: 'is-info',
} as const;

/**
 * Returns the `notices` a Calypso host gives checkout (see
 * `useCheckoutNotices()`): they're Calypso's Redux notices, shown at the top of
 * the page.
 */
export function useCalypsoCheckoutNotices(): CheckoutNotices {
	const reduxDispatch = useDispatch();
	return useMemo(
		() => ( {
			showNotice: ( { id, status, content, duration, isPersistent, isUrgent }: CheckoutNotice ) =>
				reduxDispatch(
					createNotice( NOTICE_STATUSES[ status ], content, {
						id,
						duration,
						isPersistent,
						...( isUrgent && { ariaLive: 'assertive', role: 'alert' } ),
					} )
				),
			removeNotice: ( id: string ) => reduxDispatch( removeNotice( id ) ),
		} ),
		[ reduxDispatch ]
	);
}
