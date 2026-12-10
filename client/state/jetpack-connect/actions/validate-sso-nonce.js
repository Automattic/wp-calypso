import { pick } from '@automattic/js-utils';
import debugFactory from 'debug';
import wpcom from 'calypso/lib/wp';
import { recordTracksEvent } from 'calypso/state/analytics/actions';
import {
	JETPACK_CONNECT_SSO_VALIDATION_ERROR,
	JETPACK_CONNECT_SSO_VALIDATION_REQUEST,
	JETPACK_CONNECT_SSO_VALIDATION_SUCCESS,
} from 'calypso/state/jetpack-connect/action-types';

import 'calypso/state/jetpack-connect/init';

/**
 * Module constants
 */
const debug = debugFactory( 'calypso:jetpack-connect:actions' );

export function validateSSONonce( siteId, ssoNonce ) {
	return ( dispatch ) => {
		debug( 'Attempting to validate SSO for ' + siteId );
		dispatch( {
			type: JETPACK_CONNECT_SSO_VALIDATION_REQUEST,
			siteId,
		} );

		return wpcom.req
			.post( `/jetpack-blogs/${ encodeURIComponent( siteId ) }/sso-validate`, {
				sso_nonce: ssoNonce,
			} )
			.then( async ( data ) => {
				let blogDetails = data.blog_details;
				const siteUrl = data.blog_details?.URL;

				if ( siteUrl ) {
					try {
						const siteInfo = await wpcom.req.get( '/connect/site-info', { url: siteUrl } );
						blogDetails = {
							...data.blog_details,
							isCommerceGarden: Boolean( siteInfo?.isCommerceGarden ),
						};
					} catch ( error ) {
						debug( 'Failed to fetch /connect/site-info during SSO validation', error );
					}
				}

				dispatch( recordTracksEvent( 'calypso_jpc_validate_sso_success' ) );
				dispatch( {
					type: JETPACK_CONNECT_SSO_VALIDATION_SUCCESS,
					success: data.success,
					blogDetails,
					sharedDetails: data.shared_details,
				} );
			} )
			.catch( ( error ) => {
				dispatch(
					recordTracksEvent( 'calypso_jpc_validate_sso_error', {
						error: error,
					} )
				);
				dispatch( {
					type: JETPACK_CONNECT_SSO_VALIDATION_ERROR,
					error: pick( error, [ 'error', 'status', 'message' ] ),
				} );
			} );
	};
}
