import { useEffect } from 'react';
import { useDispatch, useSelector } from 'calypso/state';
import { requestThemes } from 'calypso/state/themes/actions';
import { getThemesForQuery, isRequestingThemesForQuery } from 'calypso/state/themes/selectors';

export function useQueryThemes( siteId, query ) {
	const dispatch = useDispatch();
	const isRequesting = useSelector( ( state ) =>
		isRequestingThemesForQuery( state, siteId, query )
	);
	const hasThemes = useSelector( ( state ) => getThemesForQuery( state, siteId, query ) !== null );

	useEffect( () => {
		if ( ! isRequesting && ! hasThemes ) {
			dispatch( requestThemes( siteId, query ) );
		}
	}, [ dispatch, siteId, query, isRequesting, hasThemes ] );
}

function QueryThemes( { siteId, query } ) {
	useQueryThemes( siteId, query );
	return null;
}

export default QueryThemes;
