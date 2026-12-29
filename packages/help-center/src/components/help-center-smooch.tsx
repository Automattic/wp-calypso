import { HelpCenterSelect } from '@automattic/data-stores';
import { useGetUnreadConversations } from '@automattic/odie-client/src/data';
import { isZendeskIntroMessage } from '@automattic/odie-client/src/utils/csat';
import {
	addUnreadReplyToDocumentTitle,
	useLoadZendeskMessaging,
	useAuthenticateZendeskMessaging,
	fetchMessagingAuth,
	getSmoochIntegrationId,
	isTestModeEnvironment,
	removeUnreadRepliesFromDocumentTitle,
	useCanConnectToZendeskMessaging,
} from '@automattic/zendesk-client';
import { useQueryClient, QueryClient } from '@tanstack/react-query';
import { useSelect, useDispatch } from '@wordpress/data';
import { useCallback, useEffect, useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import Smooch from 'smooch';
import { useFeatureConfig, useHelpCenterContext } from '../contexts/HelpCenterContext';
import { blinkTitleWhileAway } from '../embed/title';
import { useChatStatus } from '../hooks';
import { useHelpCenterTracksEvent } from '../hooks/use-help-center-tracks-event';
import { HELP_CENTER_STORE } from '../stores';
import { getClientId, getZendeskConversations } from './utils';
import type { SmoochIntegrationKey, ZendeskMessage } from '@automattic/zendesk-client';

type RecordTracksEvent = ReturnType< typeof useHelpCenterTracksEvent >;

const initSmooch = async (
	jwt: string,
	externalId: string,
	integrationKey: SmoochIntegrationKey | null,
	queryClient: QueryClient,
	recordTracksEvent: RecordTracksEvent
): Promise< void > => {
	const isTestMode = isTestModeEnvironment();

	await Smooch.init( {
		integrationId: getSmoochIntegrationId( integrationKey ),
		delegate: {
			async onInvalidAuth() {
				recordTracksEvent( 'calypso_smooch_messenger_auth_error' );

				// Refresh the exact query the component subscribes to via
				// useAuthenticateZendeskMessaging( allowChat, 'messenger' ).
				// The refreshed JWT then flows back into authData → authJwtRef, so the next
				// Smooch re-init uses a valid token.
				const queryKey = [ 'getMessagingAuth', 'messenger', isTestMode, true ];
				await queryClient.invalidateQueries( { queryKey } );
				const authData = await queryClient.fetchQuery( {
					queryKey,
					queryFn: () => fetchMessagingAuth( 'messenger', true ),
				} );

				return authData.jwt;
			},
		},
		// Embedded, Smooch marks every reply as read as it comes in, seen or not: its own
		// conversation view, which we never show, counts as open and scrolled to the end.
		embedded: false,
		soundNotificationEnabled: false,
		externalId,
		jwt,
	} );
};

const playNotificationSound = () => {
	// @ts-expect-error expected because of fallback webkitAudioContext
	const audioContext = new ( window.AudioContext || window.webkitAudioContext )();

	const duration = 0.7;
	const oscillator = audioContext.createOscillator();
	const gainNode = audioContext.createGain();

	// Configure oscillator
	oscillator.type = 'sine';
	oscillator.frequency.setValueAtTime( 660, audioContext.currentTime );

	// Configure gain for a smoother fade-out
	gainNode.gain.setValueAtTime( 0.3, audioContext.currentTime );
	gainNode.gain.exponentialRampToValueAtTime( 0.001, audioContext.currentTime + duration );

	// Connect & start
	oscillator.connect( gainNode );
	gainNode.connect( audioContext.destination );
	oscillator.start();
	oscillator.stop( audioContext.currentTime + duration );
};

const conversationReadListener = (
	{ role }: ConversationReadEventPayload,
	{ conversation }: ConversationData
) => {
	// The customer read the chat, in this tab or another one.
	if ( role === 'user' ) {
		removeUnreadRepliesFromDocumentTitle( conversation.id );
	}
};

const HelpCenterSmooch: React.FC< {
	enableAuth: boolean;
	hasOpenZendeskChat?: boolean;
	/**
	 * Blink the page's title when a message comes in while the person is away from the page. For
	 * a page that shows only the Help Center, whose title is otherwise its own.
	 */
	blinksTitle?: boolean;
} > = ( { enableAuth, hasOpenZendeskChat = false, blinksTitle = false } ) => {
	const { isEligibleForChat } = useChatStatus();
	const queryClient = useQueryClient();
	const { currentUser, site } = useHelpCenterContext();
	const recordTracksEvent = useHelpCenterTracksEvent();
	const { data: canConnectToZendesk } = useCanConnectToZendeskMessaging(
		!! currentUser?.ID,
		site?.ID
	);
	const {
		isHelpCenterShown,
		isMinimized,
		isChatLoaded,
		areSoundNotificationsEnabled,
		hasPremiumSupport,
		connectionStatus,
	} = useSelect( ( select ) => {
		const helpCenterSelect: HelpCenterSelect = select( HELP_CENTER_STORE );
		return {
			isHelpCenterShown: helpCenterSelect.isHelpCenterShown(),
			isMinimized: helpCenterSelect.getIsMinimized(),
			isChatLoaded: helpCenterSelect.getIsChatLoaded(),
			areSoundNotificationsEnabled: helpCenterSelect.getAreSoundNotificationsEnabled(),
			hasPremiumSupport: helpCenterSelect.getHasPremiumSupport(),
			connectionStatus: helpCenterSelect.getZendeskConnectionStatus(),
		};
	}, [] );

	const featureConfig = useFeatureConfig();
	const { zendeskIntegrationKey } = featureConfig.chat;
	// An open human chat is enough: the user must be able to get back to it, but only
	// paid support lets them start a new one.
	const allowChat =
		canConnectToZendesk &&
		enableAuth &&
		( isEligibleForChat ||
			hasPremiumSupport ||
			featureConfig.chat.hasPremiumSupport ||
			hasOpenZendeskChat );

	const { data: authData } = useAuthenticateZendeskMessaging( allowChat, 'messenger' );
	const authJwt = authData?.jwt;
	const authExternalId = authData?.externalId;
	const authIsLoggedIn = authData?.isLoggedIn;
	const { isMessagingScriptLoaded } = useLoadZendeskMessaging( allowChat, allowChat );

	// Keep a ref to the latest JWT so the init effect can always read a fresh value
	// without listing the JWT string itself as a dependency. JWT rotation is handled
	// by Smooch's onInvalidAuth delegate — we only need to (re-)initialize when a JWT
	// transitions from absent → present, not on every value change.
	const authJwtRef = useRef< string | undefined >( authJwt );
	authJwtRef.current = authJwt;
	const hasAuthJwt = !! authJwt;
	const {
		setIsChatLoaded,
		setZendeskClientId,
		setZendeskConnectionStatus,
		setSupportTypingStatus,
	} = useDispatch( HELP_CENTER_STORE );
	const getUnreadNotifications = useGetUnreadConversations();

	const getUnreadListener = useCallback(
		( message: ZendeskMessage, data: { conversation: { id: string } } ) => {
			if ( ! isZendeskIntroMessage( message ) ) {
				if ( areSoundNotificationsEnabled ) {
					playNotificationSound();
				}
				// A page that is only the Help Center blinks its title instead of counting the replies in it.
				if ( blinksTitle ) {
					blinkTitleWhileAway(
						/* translators: Title of the browser tab or window while a message from support waits to be seen. */
						__( 'New message from support', __i18n_text_domain__ )
					);
				} else {
					addUnreadReplyToDocumentTitle( data.conversation.id );
				}
			}

			if ( isHelpCenterShown && ! isMinimized ) {
				return;
			}

			Smooch.getConversationById( data?.conversation?.id ).then( () => getUnreadNotifications() );
		},
		[
			isHelpCenterShown,
			isMinimized,
			areSoundNotificationsEnabled,
			blinksTitle,
			getUnreadNotifications,
		]
	);

	const disconnectedListener = useCallback( () => {
		setZendeskConnectionStatus( 'disconnected' );
		recordTracksEvent( 'calypso_smooch_messenger_disconnected' );
	}, [ recordTracksEvent, setZendeskConnectionStatus ] );

	const reconnectingListener = useCallback( () => {
		setZendeskConnectionStatus( 'reconnecting' );
		recordTracksEvent( 'calypso_smooch_messenger_reconnecting' );
	}, [ recordTracksEvent, setZendeskConnectionStatus ] );

	const typingStartListener = useCallback(
		( { conversation }: ConversationData ) => {
			setSupportTypingStatus( conversation.id, true );
		},
		[ setSupportTypingStatus ]
	);
	const typingStopListener = useCallback(
		( { conversation }: ConversationData ) => {
			setSupportTypingStatus( conversation.id, false );
		},
		[ setSupportTypingStatus ]
	);

	const connectedListener = useCallback( () => {
		// We only want to revert the connection status to connected if it was disconnected before.
		// We don't want a "connected" status on page load, it's only useful as a sign of a recovered connection.
		if ( connectionStatus ) {
			setZendeskConnectionStatus( 'connected' );
			recordTracksEvent( 'calypso_smooch_messenger_connected' );
		}
	}, [ connectionStatus, recordTracksEvent, setZendeskConnectionStatus ] );

	const clientIdListener = useCallback(
		( message: ZendeskMessage ) => {
			if ( message?.source?.type === 'web' && message.source?.id ) {
				setZendeskClientId( message.source?.id );
				// Unregister the listener after setting the client ID
				Smooch?.off?.( 'message:sent', clientIdListener );
			}
		},
		[ setZendeskClientId ]
	);

	// Initialize Smooch which communicates with Zendesk
	useEffect( () => {
		if ( ! isMessagingScriptLoaded || ! authIsLoggedIn || ! hasAuthJwt || ! authExternalId ) {
			return;
		}

		let retryTimeout: ReturnType< typeof setTimeout > | undefined;
		let isCancelled = false;

		const initialize = async () => {
			setIsChatLoaded( false );
			try {
				await Smooch?.destroy?.();
			} catch ( error ) {
				recordTracksEvent( 'calypso_smooch_messenger_destroy_error', {
					error: ( error as Error ).message,
					context: 'initialize',
				} );
			}

			if ( isCancelled ) {
				return;
			}

			try {
				// Read the JWT from the ref so we always use the freshest token without
				// this effect needing to re-run (and destroy + reinit Smooch) on every
				// JWT rotation. Rotations are handled by Smooch's onInvalidAuth delegate.
				await initSmooch(
					authJwtRef.current!,
					authExternalId,
					zendeskIntegrationKey,
					queryClient,
					recordTracksEvent
				);

				if ( isCancelled ) {
					return;
				}

				setIsChatLoaded( true );
				recordTracksEvent( 'calypso_smooch_messenger_init', {
					success: true,
					error: '',
				} );
			} catch ( error ) {
				if ( isCancelled ) {
					return;
				}

				setIsChatLoaded( false );
				retryTimeout = setTimeout( initialize, 30000 );
				recordTracksEvent( 'calypso_smooch_messenger_init', {
					success: false,
					error: ( error as Error ).message,
				} );
			}
		};

		initialize();

		return () => {
			isCancelled = true;
			clearTimeout( retryTimeout );
			Smooch?.destroy?.()?.catch?.( ( error: Error ) => {
				recordTracksEvent( 'calypso_smooch_messenger_destroy_error', {
					error: error.message,
					context: 'cleanup',
				} );
			} );
		};
	}, [
		isMessagingScriptLoaded,
		authIsLoggedIn,
		hasAuthJwt,
		authExternalId,
		zendeskIntegrationKey,
		setIsChatLoaded,
		queryClient,
		recordTracksEvent,
	] );

	useEffect( () => {
		if ( isChatLoaded && getZendeskConversations ) {
			const allConversations = getZendeskConversations();
			getUnreadNotifications( allConversations );
			setZendeskClientId(
				getClientId( allConversations, getSmoochIntegrationId( zendeskIntegrationKey ) )
			);
			Smooch.on( 'message:received', getUnreadListener );
			Smooch.on( 'conversation:read', conversationReadListener );
			Smooch.on( 'message:sent', clientIdListener );
			Smooch.on( 'disconnected', disconnectedListener );
			Smooch.on( 'reconnecting', reconnectingListener );
			Smooch.on( 'connected', connectedListener );
			Smooch.on( 'typing:start', typingStartListener );
			Smooch.on( 'typing:stop', typingStopListener );
		}

		return () => {
			Smooch?.off?.( 'message:received', getUnreadListener );
			Smooch?.off?.( 'conversation:read', conversationReadListener );
			Smooch?.off?.( 'message:sent', clientIdListener );
			Smooch?.off?.( 'disconnected', disconnectedListener );
			Smooch?.off?.( 'reconnecting', reconnectingListener );
			Smooch?.off?.( 'connected', connectedListener );
			Smooch?.off?.( 'typing:stop', typingStopListener );
			Smooch?.off?.( 'typing:start', typingStartListener );
		};
	}, [
		getUnreadListener,
		setZendeskConnectionStatus,
		clientIdListener,
		isChatLoaded,
		typingStartListener,
		typingStopListener,
		getUnreadNotifications,
		setZendeskClientId,
		disconnectedListener,
		reconnectingListener,
		connectedListener,
		zendeskIntegrationKey,
	] );

	return null;
};

export default HelpCenterSmooch;
