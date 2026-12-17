import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { referralRoute } from '../route';

export const referralPurchasesRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Purchases' ) } ] } ),
	getParentRoute: () => referralRoute,
	path: 'purchases',
} ).lazy( () =>
	import( '.' ).then( ( d ) => createLazyRoute( 'referral-purchases' )( { component: d.default } ) )
);
