import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { referralRoute } from '../route';

export const referralOrdersRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Referrals' ) } ] } ),
	getParentRoute: () => referralRoute,
	path: 'orders',
} ).lazy( () =>
	import( '.' ).then( ( d ) => createLazyRoute( 'referral-orders' )( { component: d.default } ) )
);
