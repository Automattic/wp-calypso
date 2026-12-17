import { addQueryArgs } from 'calypso/lib/url';
import {
	isDashboardHostLink,
	normalizeWpcomAdminSidebarHostLinks,
} from 'calypso/my-sites/sidebar/utils/normalize-wpcom-admin-sidebar-host-links';
import { ADMIN_MENU_REQUEST } from 'calypso/state/action-types';
import { receiveAdminMenu } from 'calypso/state/admin-menu/actions';
import { receiveAdminSidebarLayout } from 'calypso/state/admin-sidebar/layout/actions';
import { registerHandlers } from 'calypso/state/data-layer/handler-registry';
import { http } from 'calypso/state/data-layer/wpcom-http/actions';
import { dispatchRequest } from 'calypso/state/data-layer/wpcom-http/utils';
import { getSiteAdminUrl } from 'calypso/state/sites/selectors';

export const requestFetchAdminMenu = ( action ) =>
	http(
		{
			method: 'GET',
			path: `/sites/${ action.siteId }/admin-menu/?_locale=user`,
			apiNamespace: 'wpcom/v2',
		},
		action
	);

const sanitizeUrl = ( url, wpAdminUrl ) => {
	if ( typeof url !== 'string' ) {
		return '';
	}

	const isSafeInternalUrl = new RegExp( '^/' ).test( url );
	// The replace function removes the protocol.
	const isSafeWpAdminUrl = new RegExp( `^${ wpAdminUrl?.replace( /^https?:\/\//, '' ) }` ).test(
		url?.replace( /^https?:\/\//, '' )
	);

	const isSafeJetpackRedirectUrl = /^https:\/\/jetpack\.com\/redirect\//.test( url );

	// Gives WP Admin Customizer a chance to return to where we started from.
	if ( isSafeWpAdminUrl && url?.includes( 'wp-admin/customize.php' ) ) {
		url = addQueryArgs(
			{
				return: document.location.href,
			},
			url
		);
	}

	if (
		isSafeInternalUrl ||
		isSafeWpAdminUrl ||
		isSafeJetpackRedirectUrl ||
		isDashboardHostLink( url )
	) {
		return url;
	}

	return '';
};

const isString = ( value ) => typeof value === 'string';
const isBoolean = ( value ) => typeof value === 'boolean';
const isNullableString = ( value ) => value === null || isString( value );
const isNullableInteger = ( value ) => value === null || Number.isInteger( value );

const pickFields = ( source, validators ) => {
	const picked = {};
	for ( const [ key, isValid ] of Object.entries( validators ) ) {
		if ( isValid( source[ key ] ) ) {
			picked[ key ] = source[ key ];
		}
	}
	return picked;
};

// Jetpack and Atomic sites control this response, so keep only the fields the
// sidebar reads, with the types it expects. Keep in sync with `state/admin-menu/schema`.
const MENU_ITEM_FIELDS = {
	slug: isString,
	title: isString,
	type: isString,
	icon: isString,
	badge: isString,
	count: Number.isInteger,
	inlineText: isString,
	inlineIcon: isString,
	parent: isString,
	itemId: isString,
	source: isString,
	default_weight: Number.isInteger,
	reassignable: isBoolean,
	group_id: isNullableString,
};

const MENU_ITEM_SIGNAL_FIELDS = {
	count: isNullableInteger,
	numeric_badge: isNullableInteger,
	badge: isNullableString,
	inline_text: isNullableString,
	inline_icon: isNullableString,
	attention: isBoolean,
};

const isPlainObject = ( value ) =>
	!! value && typeof value === 'object' && ! Array.isArray( value );

const sanitizeMenuItem = ( menuItem, wpAdminUrl, { isChild = false } = {} ) => {
	if ( ! isPlainObject( menuItem ) ) {
		return null;
	}

	const sanitizedItem = {
		...pickFields( menuItem, MENU_ITEM_FIELDS ),
		url: sanitizeUrl( menuItem.url, wpAdminUrl ),
	};

	if ( menuItem.signal === null ) {
		sanitizedItem.signal = null;
	} else if ( isPlainObject( menuItem.signal ) ) {
		sanitizedItem.signal = pickFields( menuItem.signal, MENU_ITEM_SIGNAL_FIELDS );
	}

	if ( ! isChild && Array.isArray( menuItem.children ) ) {
		sanitizedItem.children = menuItem.children.map( ( subMenuItem ) =>
			sanitizeMenuItem( subMenuItem, wpAdminUrl, { isChild: true } )
		);
	}

	return sanitizedItem;
};

export const handleSuccess =
	( { siteId }, menuData ) =>
	( dispatch, getState ) => {
		const hasRedesignedEnvelope =
			menuData && ! Array.isArray( menuData ) && Array.isArray( menuData.menu );
		const rawMenuItems = hasRedesignedEnvelope ? menuData.menu : menuData;
		const groups = hasRedesignedEnvelope && Array.isArray( menuData.groups ) ? menuData.groups : [];
		const layoutDelta =
			hasRedesignedEnvelope &&
			menuData.layoutDelta &&
			Array.isArray( menuData.layoutDelta.overrides )
				? menuData.layoutDelta
				: null;

		if ( layoutDelta ) {
			dispatch( receiveAdminSidebarLayout( siteId, layoutDelta ) );
		}

		if ( ! Array.isArray( rawMenuItems ) ) {
			return dispatch( receiveAdminMenu( siteId, rawMenuItems, groups ) );
		}

		// Sanitize menu data.
		const state = getState();
		const wpAdminUrl = getSiteAdminUrl( state, siteId );
		const sanitizedMenuItems = rawMenuItems.map( ( menuItem ) =>
			sanitizeMenuItem( menuItem, wpAdminUrl )
		);

		return dispatch(
			receiveAdminMenu( siteId, normalizeWpcomAdminSidebarHostLinks( sanitizedMenuItems ), groups )
		);
	};

export const handleError = () => {
	return null;
};

registerHandlers( 'state/data-layer/wpcom/admin-menu/index.js', {
	[ ADMIN_MENU_REQUEST ]: [
		dispatchRequest( {
			fetch: requestFetchAdminMenu,
			onSuccess: handleSuccess,
			onError: handleError,
		} ),
	],
} );
