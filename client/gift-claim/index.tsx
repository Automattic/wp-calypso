import config from '@automattic/calypso-config';
import { setSectionMiddleware } from 'calypso/controller';
import GiftClaim from './main';
import type { Callback } from '@automattic/calypso-router';

export const giftClaim: Callback = ( context, next ) => {
	const { blogId = '', key = '' } = context.params;
	const isValid =
		config.isEnabled( 'checkout/wpcom-gift' ) &&
		/^[1-9]\d*$/.test( blogId ) &&
		/^[a-zA-Z0-9]+$/.test( key );

	setSectionMiddleware( { name: 'gift-claim' } )( context );

	context.primary = isValid ? (
		<GiftClaim blogId={ Number( blogId ) } claimKey={ key } />
	) : (
		<GiftClaim />
	);
	next();
};
