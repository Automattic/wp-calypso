import config from '@automattic/calypso-config';
import page, { type Callback } from '@automattic/calypso-router';
import { makeLayout, render as clientRender } from 'calypso/controller';
import GiftClaim from './main';

const giftClaim: Callback = ( context, next ) => {
	const { blogId = '', key = '' } = context.params;
	const isValid =
		config.isEnabled( 'checkout/wpcom-gift' ) &&
		/^[1-9]\d*$/.test( blogId ) &&
		/^[a-zA-Z0-9]+$/.test( key );

	context.primary = isValid ? (
		<GiftClaim blogId={ Number( blogId ) } claimKey={ key } />
	) : (
		<GiftClaim />
	);
	next();
};

export default () => {
	page( [ '/gift/claim/:blogId/:key', '/gift/claim*' ], giftClaim, makeLayout, clientRender );
};
