import { controls } from '@wordpress/data';
import { addQueryArgs } from '@wordpress/url';
import { Location } from 'history';
import { GeneratorReturnType } from '../mapped-types';
import { SiteDetails } from '../site';
import { CurrentUser } from '../user/types';
import { STORE_KEY } from './constants';
import { openHelpCenterPopup } from './popup';
import { persistPreference } from './utils';
import type {
	CheckoutSupportVariation,
	HelpCenterOptions,
	HelpCenterShowOptions,
	LoggedOutOdieChat,
} from './types';

declare global {
	interface Window {
		_sva?: {
			closeSurvey?: () => void;
		};
	}
}

export function setHelpCenterRouterHistory(
	history: { entries: Location[]; index: number } | null
) {
	persistPreference( 'help_center_router_history', history );
	return {
		type: 'HELP_CENTER_SET_HELP_CENTER_ROUTER_HISTORY',
		history,
	} as const;
}

/**
 * Set the navigate to route action.
 * @param route - The route to navigate to.
 * @param coalesceParams - Whether to coalesce the parameters with the existing parameters.
 * @returns The action object.
 */
export const setNavigateToRoute = ( route?: string, coalesceParams = false ) =>
	( {
		type: 'HELP_CENTER_SET_NAVIGATE_TO_ROUTE',
		route,
		coalesceParams,
	} ) as const;

export const setUnreadCount = ( count: number ) =>
	( {
		type: 'HELP_CENTER_SET_UNREAD_COUNT',
		count,
	} ) as const;

export const setOdieInitialPromptText = ( text: string ) =>
	( {
		type: 'HELP_CENTER_SET_ODIE_INITIAL_PROMPT_TEXT',
		text,
	} ) as const;

export const setOdieBotNameSlug = ( odieBotNameSlug: string ) =>
	( {
		type: 'HELP_CENTER_SET_ODIE_BOT_NAME_SLUG',
		odieBotNameSlug,
	} ) as const;

export const setIsMinimized = function ( minimized: boolean ) {
	persistPreference( 'help_center_minimized', minimized );
	return {
		type: 'HELP_CENTER_SET_MINIMIZED',
		minimized,
	} as const;
};

export const setLoggedOutOdieChat = ( session: LoggedOutOdieChat | undefined ) =>
	( {
		type: 'HELP_CENTER_SET_LOGGED_OUT_ODIE_CHAT',
		session,
	} ) as const;

export const setIsChatLoaded = ( isChatLoaded: boolean ) =>
	( {
		type: 'HELP_CENTER_SET_IS_CHAT_LOADED',
		isChatLoaded,
	} ) as const;

export const setAreSoundNotificationsEnabled = ( areSoundNotificationsEnabled: boolean ) =>
	( {
		type: 'HELP_CENTER_SET_ARE_SOUND_NOTIFICATIONS_ENABLED',
		areSoundNotificationsEnabled,
	} ) as const;

export const setZendeskClientId = ( zendeskClientId: string ) =>
	( {
		type: 'HELP_CENTER_SET_ZENDESK_CLIENT_ID',
		zendeskClientId,
	} ) as const;

export const setZendeskConnectionStatus = (
	connectionStatus: 'disconnected' | 'reconnecting' | 'connected'
) =>
	( {
		type: 'HELP_CENTER_SET_ZENDESK_CONNECTION_STATUS',
		connectionStatus,
	} ) as const;

export const setSupportTypingStatus = ( conversationId: string, isTyping: false ) =>
	( {
		type: 'HELP_CENTER_SET_TYPING_STATUS',
		conversationId,
		isTyping,
	} ) as const;

export const setShowMessagingLauncher = ( show: boolean ) =>
	( {
		type: 'HELP_CENTER_SET_SHOW_MESSAGING_LAUNCHER',
		show,
	} ) as const;

export const setShowMessagingWidget = ( show: boolean ) =>
	( {
		type: 'HELP_CENTER_SET_SHOW_MESSAGING_WIDGET',
		show,
	} ) as const;

export const setMessage = ( message: string ) =>
	( {
		type: 'HELP_CENTER_SET_MESSAGE',
		message,
	} ) as const;

export const setContextTerm = ( contextTerm: string ) =>
	( {
		type: 'HELP_CENTER_SET_CONTEXT_TERM',
		contextTerm,
	} ) as const;

export const setHasPremiumSupport = ( allow: boolean ) =>
	( {
		type: 'HELP_CENTER_SET_HAS_PREMIUM_SUPPORT',
		allow,
	} ) as const;

export const setHelpCenterOptions = ( options: HelpCenterOptions ) => ( {
	type: 'HELP_CENTER_SET_OPTIONS' as const,
	options,
} );

export const setCheckoutSupportVariation = ( variation: CheckoutSupportVariation | undefined ) =>
	( {
		type: 'HELP_CENTER_SET_CHECKOUT_SUPPORT_VARIATION',
		variation,
	} ) as const;

const receiveCurrentUser = ( user: CurrentUser | undefined ) =>
	( {
		type: 'HELP_CENTER_SET_CURRENT_USER',
		user,
	} ) as const;

/**
 * Set the current user in the help center store.
 * This value is needed because the store makes decisions based on the logged in status.
 *
 * A page can ask whether the Help Center is open or minimized before the Help Center knows the user
 * (checkout does, on load). Those first reads come from local storage instead of the user's
 * preferences, so they're restored again once the user is known.
 * @param user - The current user to set.
 * @yields The action that sets the user, then the ones that restore the open and minimized state.
 */
export const setCurrentUser = function* ( user: CurrentUser | undefined ) {
	const wasLoggedIn: boolean = yield controls.select( STORE_KEY, 'getIsLoggedIn' );

	yield receiveCurrentUser( user );

	if ( ! wasLoggedIn && user?.ID ) {
		yield controls.dispatch( STORE_KEY, 'invalidateResolution', 'isHelpCenterShown', [] );
		yield controls.dispatch( STORE_KEY, 'invalidateResolution', 'getHelpCenterRouterHistory', [] );
		yield controls.dispatch( STORE_KEY, 'invalidateResolution', 'getIsMinimized', [] );
	}
};

export const showHelpCenter = function ( show: boolean ) {
	persistPreference( 'help_center_open', show );
	return {
		type: 'HELP_CENTER_SET_SHOW',
		show,
	} as const;
};

export const setShowHelpCenter = function* (
	show: boolean,
	options: HelpCenterShowOptions = {
		hasPremiumSupport: false,
		hideBackButton: false,
		contextTerm: '',
	},
	/**
	 * When the Help Center is minimized and someone clicks the (?) toggle button, we should maximize it.
	 * But this means ignoring the `show=false` value the button will send. The problem is we'll also ignore the `show=false` when the close (x) buttons is clicked too.
	 * `forceClose` listens to the show value always. Which the (x) button sets to true.
	 */
	forceClose = false
) {
	// Before the first yield: browsers only let a click handler open a window.
	if ( show && openHelpCenterPopup() ) {
		return { type: 'HELP_CENTER_SET_SHOW', show: false } as const;
	}

	const isMinimized: boolean = yield controls.resolveSelect( STORE_KEY, 'getIsMinimized' );

	// Opening or closing the Help Center should reset the minimized state.
	if ( ! show && ! forceClose && isMinimized ) {
		yield setIsMinimized( false );
		return showHelpCenter( true );
	}

	if ( ! show ) {
		yield setNavigateToRoute( undefined );
		// Reset the local navigation history when closing the help center.
		yield setHelpCenterRouterHistory( null );
		return showHelpCenter( false );
	}

	yield setShowMessagingWidget( false );
	yield setContextTerm( options?.contextTerm || '' );
	// Only opening from checkout passes a variation, so opening from anywhere else clears it
	// and the experiment's treatment doesn't follow the user around Calypso.
	yield setCheckoutSupportVariation( options?.checkoutSupportVariation );

	if ( isMinimized ) {
		yield setIsMinimized( false );
	}

	if ( options?.hasPremiumSupport ) {
		yield setHasPremiumSupport( true );
	}

	if ( options ) {
		// Keep the variation out of the options, which are merged and never reset.
		const { checkoutSupportVariation, ...helpCenterOptions } = options;
		yield setHelpCenterOptions( helpCenterOptions );
	}

	// Close any Survicate survey that may already be visible.
	// This covers the case where Survicate loads before the Help Center store
	// is registered, so invokeSurvicateEvent's store-based guard can't catch it.
	if ( typeof window !== 'undefined' ) {
		window._sva?.closeSurvey?.();
	}

	return showHelpCenter( true );
};

export const setSubject = ( subject: string ) =>
	( {
		type: 'HELP_CENTER_SET_SUBJECT',
		subject,
	} ) as const;

export const setUserDeclaredSiteUrl = ( url: string ) =>
	( {
		type: 'HELP_CENTER_SET_USER_DECLARED_SITE_URL',
		url,
	} ) as const;

export const setUserDeclaredSite = ( site: SiteDetails | undefined ) =>
	( {
		type: 'HELP_CENTER_SET_USER_DECLARED_SITE',
		site,
	} ) as const;

export const resetStore = () =>
	( {
		type: 'HELP_CENTER_RESET_STORE',
	} ) as const;

export const setNewMessagingChat = function* ( {
	initialMessage,
	section,
	siteUrl,
	siteId,
	userFieldFlowName,
	externalChatProvider,
	externalChatId,
}: {
	initialMessage: string;
	section?: string;
	siteUrl?: string;
	siteId?: string;
	userFieldFlowName?: string;
	externalChatProvider?: string;
	externalChatId?: string;
} ) {
	const url = addQueryArgs( '/odie', {
		provider: 'zendesk',
		userFieldMessage: initialMessage,
		section,
		siteUrl,
		siteId,
		userFieldFlowName,
		externalChatProvider,
		externalChatId,
	} );
	yield setNavigateToRoute( url );
	yield setShowHelpCenter( true );
};

export const setNavigateToOdie = function* () {
	yield setNavigateToRoute( '/odie' );
	yield setShowHelpCenter( true );
};

/**
 * Open the Help Center on the Odie (AI) assistant with optional context.
 * Does not add provider=zendesk, so the user stays in the AI chat instead of human support.
 */
export const setOpenOdieWithContext = function* ( {
	initialMessage,
	section,
	siteUrl,
	siteId,
}: {
	initialMessage: string;
	section?: string;
	siteUrl?: string;
	siteId?: string | number;
} ) {
	const url = addQueryArgs( '/odie', {
		userFieldMessage: initialMessage,
		section,
		siteUrl,
		siteId: siteId != null ? String( siteId ) : undefined,
	} );
	yield setNavigateToRoute( url );
	yield setShowHelpCenter( true );
};

export const setShowSupportDoc = function* ( link: string, postId?: number, blogId?: number ) {
	if ( openHelpCenterPopup( { link } ) ) {
		return;
	}

	const params = new URLSearchParams( {
		link,
		...( postId && { postId: String( postId ) } ),
		...( blogId && { blogId: String( blogId ) } ), // Conditionally add blogId if it exists, the default is support blog
	} );

	yield setNavigateToRoute( `/post/?${ params }` );
	yield setShowHelpCenter( true );
	yield setIsMinimized( false );
};

export type HelpCenterAction =
	| ReturnType<
			| typeof setShowMessagingLauncher
			| typeof setShowMessagingWidget
			| typeof setSubject
			| typeof resetStore
			| typeof setMessage
			| typeof setLoggedOutOdieChat
			| typeof setContextTerm
			| typeof setUserDeclaredSite
			| typeof setUserDeclaredSiteUrl
			| typeof setUnreadCount
			| typeof setIsChatLoaded
			| typeof setAreSoundNotificationsEnabled
			| typeof setZendeskClientId
			| typeof setSupportTypingStatus
			| typeof setZendeskConnectionStatus
			| typeof setNavigateToRoute
			| typeof setOdieInitialPromptText
			| typeof setHelpCenterRouterHistory
			| typeof setIsMinimized
			| typeof setOdieBotNameSlug
			| typeof setHasPremiumSupport
			| typeof setHelpCenterOptions
			| typeof setCheckoutSupportVariation
			| typeof receiveCurrentUser
	  >
	| GeneratorReturnType< typeof setShowHelpCenter >;
