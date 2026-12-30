import wpcom from 'calypso/lib/wp';
import {
	SITE_KEYRINGS_REQUEST,
	SITE_KEYRINGS_REQUEST_FAILURE,
	SITE_KEYRINGS_REQUEST_SUCCESS,
	SITE_KEYRINGS_DELETE_SUCCESS,
} from 'calypso/state/action-types';

import 'calypso/state/site-keyrings/init';

/**
 * Returns an action thunk which, when invoked, triggers a network request to
 * retrieve site keyrings
 * @param  {number} siteId Site ID
 * @returns {Function}      Action thunk
 */
export function requestSiteKeyrings( siteId ) {
	return ( dispatch ) => {
		dispatch( {
			type: SITE_KEYRINGS_REQUEST,
			siteId,
		} );

		return wpcom.req
			.get( `/sites/${ siteId }/keyrings` )
			.then( ( keyrings ) => {
				dispatch( {
					type: SITE_KEYRINGS_REQUEST_SUCCESS,
					siteId,
					keyrings,
				} );

				return keyrings;
			} )
			.catch( ( error ) => {
				dispatch( {
					type: SITE_KEYRINGS_REQUEST_FAILURE,
					siteId,
					error,
				} );

				return Promise.reject( error );
			} );
	};
}

export function deleteSiteKeyring( siteId, keyringId, externalUserId = null ) {
	return ( dispatch ) => {
		return wpcom.req
			.post(
				`/sites/${ siteId }/keyrings/${ keyringId }/delete`,
				{},
				{
					external_user_id: externalUserId,
				}
			)
			.then( ( body ) => {
				dispatch( {
					type: SITE_KEYRINGS_DELETE_SUCCESS,
					siteId,
					keyringId,
					externalUserId,
				} );

				return body;
			} )
			.catch( ( error ) => {
				return Promise.reject( error );
			} );
	};
}
