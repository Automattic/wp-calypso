import { useTranslate } from 'i18n-calypso';
import { useEffect } from 'react';
import { useDispatch } from 'calypso/state';
import { successNotice } from 'calypso/state/notices/actions';

/**
 * Shows a success notice when the page was opened with `?status=unsubscribed`, which the
 * unsubscribe links in subscription emails add when they redirect here, then removes the
 * parameter so a reload doesn't show it again.
 */
const useUnsubscribedNotice = () => {
	const translate = useTranslate();
	const dispatch = useDispatch();

	useEffect( () => {
		const url = new URL( window.location.href );

		if ( url.searchParams.get( 'status' ) === 'unsubscribed' ) {
			dispatch(
				successNotice( translate( 'You have successfully unsubscribed.' ), { duration: 8000 } )
			);
			url.searchParams.delete( 'status' );
			window.history.replaceState( null, '', url.toString() );
		}
	}, [ dispatch, translate ] );
};

export default useUnsubscribedNotice;
