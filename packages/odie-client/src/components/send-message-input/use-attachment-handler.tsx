import { HelpCenterSelect } from '@automattic/data-stores';
import {
	useAttachFileToConversation,
	useAuthenticateZendeskMessaging,
	zendeskMessageConverter,
} from '@automattic/zendesk-client';
import { DropZone } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { useCallback, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { error, image, Icon } from '@wordpress/icons';
import { canAccessWpcomApis } from 'wpcom-proxy-request';
import { HELP_CENTER_STORE } from '../../constants';
import { useOdieAssistantContext } from '../../context';
import { uploadAgentFiles } from '../../data/odie-agent';
import { useCanUseAgent } from '../../hooks/use-can-use-agent';
import { useIsWaitingForFirstMessage } from '../../hooks/use-is-pending-direct-chat';
import { useLoggedOutSession } from '../../hooks/use-logged-out-session';
import { AttachmentPreviews } from '../attachment-preview';

const NOTICE_BAD_FORMAT = {
	icon: <Icon size={ 24 } icon={ error } />,
	message: __(
		'Only images, .txt, .log, .csv, .pdf, or .zip files are supported.',
		__i18n_text_domain__
	),
	dismissible: true,
	onDismiss: () => {},
};

const getUploadFailedNotice = ( fileCount: number, onDismiss: () => void ) => ( {
	icon: <Icon size={ 24 } icon={ error } />,
	message:
		1 === fileCount
			? __( "We couldn't send this file. Please try again.", __i18n_text_domain__ )
			: __( "We couldn't send these files. Please try again.", __i18n_text_domain__ ),
	dismissible: true,
	onDismiss,
} );

const SUPPORTED_ATTACHMENT_MIME_TYPES = [
	'image/png',
	'image/jpg',
	'image/jpeg',
	'image/gif',
	'text/plain',
	'text/csv',
	'application/pdf',
	'application/zip',
	'application/x-zip-compressed',
];
const SUPPORTED_IMAGE_MIME_TYPES = [ 'image/png', 'image/jpg', 'image/jpeg', 'image/gif' ];
const SUPPORTED_ATTACHMENT_EXTENSIONS = [
	'.png',
	'.jpg',
	'.jpeg',
	'.gif',
	'.txt',
	'.log',
	'.csv',
	'.pdf',
	'.zip',
];
const MAX_ATTACHMENTS = 5;

// What the agent endpoint accepts for one message.
const AGENT_MIME_TYPES = [ 'image/png', 'image/jpeg', 'image/gif', 'text/plain', 'text/csv' ];
const MAX_AGENT_FILES = 4;

const AGENT_NOTICE_BAD_FORMAT = {
	icon: <Icon size={ 24 } icon={ error } />,
	message: __( 'Only images, .txt, or .csv files are supported.', __i18n_text_domain__ ),
	dismissible: true,
	onDismiss: () => {},
};

function isSupportedAttachment( file: File ) {
	const lowerCaseName = file.name.toLowerCase();
	return (
		SUPPORTED_ATTACHMENT_MIME_TYPES.includes( file.type ) ||
		SUPPORTED_ATTACHMENT_EXTENSIONS.some( ( extension ) => lowerCaseName.endsWith( extension ) )
	);
}

const getFileType = ( file: File ) => {
	if ( file.type.startsWith( 'image/' ) ) {
		return 'image-placeholder';
	}
	return 'file-placeholder';
};

const getPlaceholderAttachmentMessage = ( file: File ) => {
	return zendeskMessageConverter( {
		id: crypto.randomUUID(),
		role: 'user',
		type: getFileType( file ),
		text: '',
		received: new Date().getTime(),
		// No `temporary_id`: the file is uploaded already, so this isn't a message waiting to be sent.
		// A chat refresh keeps only those, so it swaps this placeholder for the file Zendesk returns.
		metadata: {
			local_timestamp: Date.now() / 1000,
		},
		source: { type: 'web', id: '', integrationId: '' },
		mediaUrl: URL.createObjectURL( file ),
		altText: file.name,
	} );
};

export const useAttachmentHandler = () => {
	const {
		trackEvent,
		chat,
		addMessage,
		isUserEligibleForPaidSupport,
		hasOpenZendeskChat,
		zendeskIntegrationKey,
		areAgentFilesEnabled,
	} = useOdieAssistantContext();
	const canUseAgent = useCanUseAgent();
	const { isLoggedOutSession } = useLoggedOutSession();
	const isWaitingForFirstMessage = useIsWaitingForFirstMessage();
	const canAttachToAgent =
		!! areAgentFilesEnabled &&
		canUseAgent &&
		// The upload token comes from the WordPress.com API, which the Help Center proxy doesn't cover.
		canAccessWpcomApis() &&
		// Uploads take a user, and a logged-out chat must not be tied to one.
		! isLoggedOutSession &&
		chat.provider === 'odie' &&
		! isWaitingForFirstMessage;
	const isUploadingToAgentRef = useRef( false );
	const [ isUploadingToAgent, setIsUploadingToAgent ] = useState( false );
	const [ attachmentPreviewFiles, setAttachmentPreviewFiles ] = useState< File[] >( [] );
	const [ badFormatNotice, setBadFormatNotice ] = useState<
		typeof NOTICE_BAD_FORMAT | typeof AGENT_NOTICE_BAD_FORMAT
	>();
	const [ uploadErrorNotice, setUploadErrorNotice ] =
		useState< ReturnType< typeof getUploadFailedNotice > >();

	const { data: authData } = useAuthenticateZendeskMessaging(
		isUserEligibleForPaidSupport || hasOpenZendeskChat,
		'messenger'
	);

	const { zendeskClientId, connectionStatus } = useSelect( ( select ) => {
		const helpCenterSelect: HelpCenterSelect = select( HELP_CENTER_STORE );
		const connectionStatus = helpCenterSelect.getZendeskConnectionStatus();
		return {
			zendeskClientId: helpCenterSelect.getZendeskClientId(),
			connectionStatus,
		};
	}, [] );

	const inferredClientId = chat.clientId ? chat.clientId : zendeskClientId;

	const { isPending: isAttachingToConversation, mutateAsync: attachFileToConversation } =
		useAttachFileToConversation();

	const handleFileUpload = useCallback(
		async ( files: File[] ) => {
			setBadFormatNotice( undefined );
			const newAttachmentPreviewFiles = [ ...attachmentPreviewFiles ];
			const limitedFiles = files.slice(
				0,
				canAttachToAgent
					? Math.max( 0, MAX_AGENT_FILES - newAttachmentPreviewFiles.length )
					: MAX_ATTACHMENTS
			);
			let anyUnsupportedFormats = false;
			for ( const file of limitedFiles ) {
				if (
					canAttachToAgent ? AGENT_MIME_TYPES.includes( file.type ) : isSupportedAttachment( file )
				) {
					// Avoid duplicates.
					if ( ! newAttachmentPreviewFiles.some( ( f ) => f.name === file.name ) ) {
						newAttachmentPreviewFiles.push( file );
					}
				} else {
					anyUnsupportedFormats = true;
				}
			}
			setAttachmentPreviewFiles( newAttachmentPreviewFiles );
			if ( anyUnsupportedFormats ) {
				setBadFormatNotice( {
					...( canAttachToAgent ? AGENT_NOTICE_BAD_FORMAT : NOTICE_BAD_FORMAT ),
					onDismiss: () => setBadFormatNotice( undefined ),
				} );
			}
		},

		[ setAttachmentPreviewFiles, attachmentPreviewFiles, setBadFormatNotice, canAttachToAgent ]
	);

	const sendAttachments = useCallback( async () => {
		setBadFormatNotice( undefined );
		setUploadErrorNotice( undefined );
		if ( attachmentPreviewFiles.length > 0 ) {
			if ( authData && chat.conversationId && inferredClientId ) {
				// Resolves to whether Zendesk accepted the file, and shows the file in the chat
				// if it did.
				const uploadFile = async ( file: File ) => {
					const response = await attachFileToConversation( {
						authData,
						file,
						conversationId: chat.conversationId as string,
						clientId: inferredClientId,
						integrationKey: zendeskIntegrationKey,
					} ).catch( () => undefined );
					// `fetch` resolves on HTTP errors too, so without this check a file Zendesk
					// turned down would show as sent.
					if ( ! response?.ok ) {
						trackEvent( 'send_message_attachment_failed', {
							type: file.type,
							...( response && { status: response.status } ),
						} );
						return false;
					}
					addMessage( getPlaceholderAttachmentMessage( file ) );
					trackEvent( 'send_message_attachment', { type: file.type } );
					return true;
				};
				const accepted = await Promise.all( attachmentPreviewFiles.map( uploadFile ) );
				const sentFiles = attachmentPreviewFiles.filter( ( _file, index ) => accepted[ index ] );
				// Files that didn't go through stay in the previews for the user to send again.
				setAttachmentPreviewFiles( ( files ) =>
					files.filter( ( file ) => ! sentFiles.includes( file ) )
				);
				const failedCount = attachmentPreviewFiles.length - sentFiles.length;
				if ( failedCount > 0 ) {
					setUploadErrorNotice(
						getUploadFailedNotice( failedCount, () => setUploadErrorNotice( undefined ) )
					);
				}
			}
		}
	}, [
		attachmentPreviewFiles,
		attachFileToConversation,
		authData,
		chat.conversationId,
		inferredClientId,
		zendeskIntegrationKey,
		addMessage,
		trackEvent,
		setBadFormatNotice,
		setUploadErrorNotice,
	] );

	/**
	 * Upload the files for a message to the AI.
	 * @returns The uploaded files, or null if the message must wait: the upload failed, which keeps
	 * the files for the user to try again, or another one is running.
	 */
	const uploadFilesToAgent = useCallback( async () => {
		if ( isUploadingToAgentRef.current ) {
			return null;
		}
		if ( ! canAttachToAgent || ! attachmentPreviewFiles.length ) {
			return [];
		}

		// A ref, because the state updates too late to stop a second Enter press.
		isUploadingToAgentRef.current = true;
		setIsUploadingToAgent( true );
		setUploadErrorNotice( undefined );
		try {
			const uploadedFiles = await uploadAgentFiles( attachmentPreviewFiles );
			setAttachmentPreviewFiles( [] );
			return uploadedFiles;
		} catch {
			setUploadErrorNotice(
				getUploadFailedNotice( attachmentPreviewFiles.length, () =>
					setUploadErrorNotice( undefined )
				)
			);
			return null;
		} finally {
			isUploadingToAgentRef.current = false;
			setIsUploadingToAgent( false );
		}
	}, [ attachmentPreviewFiles, canAttachToAgent ] );

	const onFilesDrop = ( files: File[] ) => {
		if ( files.length > 0 ) {
			handleFileUpload( files );
		}
	};

	const isAttachingFile = isAttachingToConversation || isUploadingToAgent;
	const showAttachmentButton = canAttachToAgent || ( chat.conversationId && inferredClientId );
	const isLiveChat = chat.provider?.startsWith( 'zendesk' );

	// Handle paste events for images
	const handleImagePaste = useCallback(
		( e: React.KeyboardEvent< HTMLTextAreaElement > ) => {
			// Files can't be sent in this chat
			if ( ! showAttachmentButton ) {
				return;
			}

			if ( e.key === 'v' && ( e.ctrlKey || e.metaKey ) ) {
				setTimeout( () => {
					navigator.clipboard
						.read()
						.then( ( items ) => {
							for ( const item of items ) {
								for ( const type of item.types ) {
									if ( SUPPORTED_IMAGE_MIME_TYPES.includes( type ) ) {
										item.getType( type ).then( ( blob ) => {
											const file = new File( [ blob ], 'pasted-image.png', { type } );
											handleFileUpload( [ file ] );
										} );
										break;
									}
								}
							}
						} )
						.catch( () => {
							// Clipboard API not supported
						} );
				}, 0 );
			}
		},
		[ handleFileUpload, showAttachmentButton ]
	);

	const AttachmentDropZone = () => {
		if ( ! showAttachmentButton ) {
			return null;
		}

		return (
			<DropZone
				onFilesDrop={ onFilesDrop }
				label={
					canAttachToAgent
						? __( 'Attach file', __i18n_text_domain__ )
						: __( 'Share this file with our Happiness Engineers', __i18n_text_domain__ )
				}
			/>
		);
	};

	const attachmentAction = {
		id: 'attachment',
		icon: <Icon size={ 18 } icon={ image } />,
		onClick: () => {
			const input = document.createElement( 'input' );
			input.type = 'file';
			input.multiple = true;
			input.accept = (
				canAttachToAgent
					? AGENT_MIME_TYPES
					: SUPPORTED_ATTACHMENT_MIME_TYPES.concat( SUPPORTED_ATTACHMENT_EXTENSIONS )
			).join( ', ' );
			// iOS Safari never fires `change` on a file input that isn't in the document.
			input.style.display = 'none';
			document.body.appendChild( input );
			input.onchange = () => {
				const files = input.files;
				input.remove();
				if ( files?.length ) {
					handleFileUpload( Array.from( files ) );
				}
			};
			input.addEventListener( 'cancel', () => input.remove() );
			input.click();
		},
		variant: 'ghost' as const,
		disabled:
			isAttachingFile ||
			( isLiveChat && [ 'disconnected', 'reconnecting' ].includes( connectionStatus ?? '' ) ),
		'aria-label': __( 'Attach file', __i18n_text_domain__ ),
	};

	return {
		handleFileUpload,
		sendAttachments,
		uploadFilesToAgent,
		attachmentPreviews: attachmentPreviewFiles.length ? (
			<AttachmentPreviews
				attachmentPreviews={ attachmentPreviewFiles }
				isAttachingFile={ isAttachingFile }
				onCancel={ ( index ) =>
					setAttachmentPreviewFiles( attachmentPreviewFiles.filter( ( _, i ) => i !== index ) )
				}
			/>
		) : null,
		badFormatNotice,
		uploadErrorNotice,
		handleImagePaste,
		attachmentAction,
		isAttachingFile,
		showAttachmentButton,
		AttachmentDropZone,
	};
};
