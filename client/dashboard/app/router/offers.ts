import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { getOffersPrototypeState } from '../../offers/store';
import { dashboardRedirect } from './redirect';
import { rootRoute } from './root';

/**
 * Routes for the offers prototype: the Home landing page and the Offers page. Only added to the
 * route tree when the `dashboard/offers-prototype` flag is on. Each one steps aside to Sites when
 * its surface is switched off in the prototype panel.
 */
export const homeRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Home' ) } ] } ),
	getParentRoute: () => rootRoute,
	path: 'home',
	beforeLoad: () => {
		if ( ! getOffersPrototypeState().surfaces.home ) {
			throw dashboardRedirect( { to: '/sites' } );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/home' ).then( ( d ) =>
		createLazyRoute( 'home' )( { component: d.default } )
	)
);

export const offersRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Offers' ) } ] } ),
	getParentRoute: () => rootRoute,
	path: 'offers',
	beforeLoad: () => {
		if ( ! getOffersPrototypeState().surfaces.offersPage ) {
			throw dashboardRedirect( { to: '/sites' } );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/offers' ).then( ( d ) =>
		createLazyRoute( 'offers' )( { component: d.default } )
	)
);

export const createOffersRoutes = () => [ homeRoute, offersRoute ];
