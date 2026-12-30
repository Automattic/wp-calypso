import {
	createSiteKeyring,
	updateSiteKeyring,
	deleteSiteKeyring,
} from 'calypso/state/site-keyrings/actions';
import {
	getSiteKeyringsForService,
	getSiteKeyringConnection,
} from 'calypso/state/site-keyrings/selectors';

export const disconnectGoogleMyBusinessAccount = ( siteId, keyringId ) => ( dispatch ) =>
	dispatch( deleteSiteKeyring( siteId, keyringId ) );

export const disconnectAllGoogleMyBusinessAccounts = ( siteId ) => ( dispatch, getState ) =>
	Promise.all(
		getSiteKeyringsForService( getState(), siteId, 'google_my_business' ).map( ( siteKeyring ) =>
			dispatch( disconnectGoogleMyBusinessAccount( siteId, siteKeyring.keyring_id ) )
		)
	);

export const connectGoogleMyBusinessAccount =
	( siteId, keyringId, locationId = null ) =>
	( dispatch, getState ) => {
		if ( getSiteKeyringConnection( getState(), siteId, keyringId ) ) {
			return Promise.resolve();
		}

		return dispatch( disconnectAllGoogleMyBusinessAccounts( siteId ) ).then( () =>
			dispatch(
				createSiteKeyring( siteId, {
					keyring_id: keyringId,
					service: 'google_my_business',
					external_user_id: locationId,
				} )
			)
		);
	};

export const connectGoogleMyBusinessLocation = ( siteId, keyringId, locationId ) => ( dispatch ) =>
	dispatch( updateSiteKeyring( siteId, keyringId, locationId ) );
