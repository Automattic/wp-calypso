import { deleteSiteKeyring } from 'calypso/state/site-keyrings/actions';
import { getSiteKeyringsForService } from 'calypso/state/site-keyrings/selectors';

export const disconnectGoogleMyBusinessAccount = ( siteId, keyringId ) => ( dispatch ) =>
	dispatch( deleteSiteKeyring( siteId, keyringId ) );

export const disconnectAllGoogleMyBusinessAccounts = ( siteId ) => ( dispatch, getState ) =>
	Promise.all(
		getSiteKeyringsForService( getState(), siteId, 'google_my_business' ).map( ( siteKeyring ) =>
			dispatch( disconnectGoogleMyBusinessAccount( siteId, siteKeyring.keyring_id ) )
		)
	);
