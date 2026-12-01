import { act, renderHook, waitFor } from '@testing-library/react';
import { type Mock, vi } from 'vitest';
import { useOdieAssistantContext } from '../../../context';
import { useAttachmentHandler } from '../use-attachment-handler';

const mockAddMessage = vi.fn();
const mockAttachFileToConversation = vi.fn().mockResolvedValue( { ok: true, status: 201 } );
const mockTrackEvent = vi.fn();
// Arguments: whether the token may be fetched, and the token type.
const mockUseAuthenticateZendeskMessaging = vi.fn< ( ...args: [ boolean, string ] ) => object >(
	() => ( {
		data: { token: 'token' },
	} )
);

vi.mock( '@wordpress/i18n', () => {
	Object.assign( globalThis, { __i18n_text_domain__: 'default' } );
	return {
		__: ( text: string ) => text,
		_n: ( single: string, plural: string, count: number ) => ( count === 1 ? single : plural ),
	};
} );

vi.mock( '@wordpress/components', () => ( {
	DropZone: () => null,
} ) );

vi.mock( '@wordpress/data', () => ( {
	useSelect: () => ( {
		zendeskClientId: 'zendesk-client-id',
		connectionStatus: 'connected',
	} ),
} ) );

vi.mock( '@automattic/zendesk-client', () => ( {
	useAttachFileToConversation: () => ( {
		isPending: false,
		mutateAsync: mockAttachFileToConversation,
	} ),
	useAuthenticateZendeskMessaging: ( enabled: boolean, type: string ) =>
		mockUseAuthenticateZendeskMessaging( enabled, type ),
	zendeskMessageConverter: vi.fn( ( message ) => ( {
		...message,
		content: message.type === 'file-placeholder' ? `📎 ${ message.altText }` : '',
	} ) ),
} ) );

vi.mock( '../../../context', () => ( {
	useOdieAssistantContext: vi.fn(),
} ) );

const mockUploadAgentFiles = vi.fn();
let mockCanUseAgent = false;

vi.mock( '../../../data/odie-agent', () => ( {
	uploadAgentFiles: ( files: File[] ) => mockUploadAgentFiles( files ),
} ) );

vi.mock( '../../../hooks/use-can-use-agent', () => ( {
	useCanUseAgent: () => mockCanUseAgent,
} ) );

let mockIsLoggedOutSession = false;
let mockCanAccessWpcomApis = true;

vi.mock( 'wpcom-proxy-request', () => ( {
	canAccessWpcomApis: () => mockCanAccessWpcomApis,
} ) );

vi.mock( '../../../hooks/use-logged-out-session', () => ( {
	useLoggedOutSession: () => ( { isLoggedOutSession: mockIsLoggedOutSession } ),
} ) );

vi.mock( '../../../hooks/use-is-pending-direct-chat', () => ( {
	useIsWaitingForFirstMessage: () => false,
} ) );

vi.mock( '../../../constants', () => ( {
	HELP_CENTER_STORE: 'help-center',
} ) );

vi.mock( '../../attachment-preview', () => ( {
	AttachmentPreviews: () => null,
} ) );

beforeEach( () => {
	vi.clearAllMocks();
	mockCanUseAgent = false;
	mockIsLoggedOutSession = false;
	mockCanAccessWpcomApis = true;
	Object.defineProperty( crypto, 'randomUUID', {
		configurable: true,
		value: vi.fn( () => 'temporary-id' ),
	} );
	Object.defineProperty( URL, 'createObjectURL', {
		configurable: true,
		value: vi.fn( () => 'blob:attachment' ),
	} );
	( useOdieAssistantContext as Mock ).mockReturnValue( {
		trackEvent: mockTrackEvent,
		addMessage: mockAddMessage,
		isUserEligibleForPaidSupport: true,
		chat: {
			clientId: 'client-id',
			conversationId: 'conversation-id',
			provider: 'zendesk',
		},
	} );
} );

const getPreviewFiles = ( attachmentPreviews: React.ReactNode ) =>
	( attachmentPreviews as React.ReactElement< { attachmentPreviews: File[] } > ).props
		.attachmentPreviews;

describe( 'useAttachmentHandler', () => {
	it( 'accepts a text file without showing a bad-format notice', async () => {
		const { result } = renderHook( () => useAttachmentHandler() );
		const file = new File( [ 'status' ], 'system-status.txt', { type: 'text/plain' } );

		await act( async () => result.current.handleFileUpload( [ file ] ) );

		expect( getPreviewFiles( result.current.attachmentPreviews ) ).toEqual( [ file ] );
		expect( result.current.badFormatNotice ).toBeUndefined();
	} );

	it( 'accepts a log file with no MIME type by its extension', async () => {
		const { result } = renderHook( () => useAttachmentHandler() );
		const file = new File( [ 'status' ], 'system-status.log', { type: '' } );

		await act( async () => result.current.handleFileUpload( [ file ] ) );

		expect( getPreviewFiles( result.current.attachmentPreviews ) ).toEqual( [ file ] );
		expect( result.current.badFormatNotice ).toBeUndefined();
	} );

	it( 'rejects an unsupported file and shows a bad-format notice', async () => {
		const { result } = renderHook( () => useAttachmentHandler() );
		const file = new File( [ 'binary' ], 'program.exe', {
			type: 'application/x-msdownload',
		} );

		await act( async () => result.current.handleFileUpload( [ file ] ) );

		expect( result.current.attachmentPreviews ).toBeNull();
		expect( result.current.badFormatNotice ).toBeDefined();
	} );

	it( 'does not attach plain text from the clipboard', async () => {
		const getType = vi.fn();
		const read = vi.fn().mockResolvedValue( [
			{
				types: [ 'text/plain' ],
				getType,
			},
		] );
		Object.defineProperty( navigator, 'clipboard', {
			configurable: true,
			value: { read },
		} );
		const { result } = renderHook( () => useAttachmentHandler() );

		act( () => {
			result.current.handleImagePaste( {
				key: 'v',
				ctrlKey: true,
				metaKey: false,
			} as React.KeyboardEvent< HTMLTextAreaElement > );
		} );

		await waitFor( () => expect( read ).toHaveBeenCalled() );
		expect( getType ).not.toHaveBeenCalled();
		expect( result.current.attachmentPreviews ).toBeNull();
	} );

	it( 'creates a file placeholder containing the non-image filename', async () => {
		const { result } = renderHook( () => useAttachmentHandler() );
		const file = new File( [ 'status' ], 'system-status.txt', { type: 'text/plain' } );

		await act( async () => result.current.handleFileUpload( [ file ] ) );
		await act( async () => result.current.sendAttachments() );

		await waitFor( () => {
			expect( mockAddMessage ).toHaveBeenCalledWith(
				expect.objectContaining( {
					type: 'file-placeholder',
					altText: 'system-status.txt',
				} )
			);
		} );
	} );
} );

describe( 'useAttachmentHandler – attach button', () => {
	const openPicker = ( onClick: () => void ) => {
		const click = vi
			.spyOn( HTMLInputElement.prototype, 'click' )
			.mockImplementation( () => undefined );
		onClick();
		click.mockRestore();
		return document.body.querySelector< HTMLInputElement >( 'input[type="file"]' );
	};

	it( 'keeps the file input in the document until a file is picked', async () => {
		const { result } = renderHook( () => useAttachmentHandler() );
		const input = openPicker( result.current.attachmentAction.onClick );

		expect( input ).not.toBeNull();

		const file = new File( [ 'jpeg' ], 'image.jpg', { type: 'image/jpeg' } );
		Object.defineProperty( input, 'files', { value: [ file ] } );
		await act( async () => input!.dispatchEvent( new Event( 'change' ) ) );

		expect( document.body.contains( input ) ).toBe( false );
		expect( getPreviewFiles( result.current.attachmentPreviews ) ).toEqual( [ file ] );
	} );

	it( 'removes the file input when the picker is cancelled', () => {
		const { result } = renderHook( () => useAttachmentHandler() );
		const input = openPicker( result.current.attachmentAction.onClick );

		input!.dispatchEvent( new Event( 'cancel' ) );

		expect( document.body.contains( input ) ).toBe( false );
	} );
} );

describe( 'useAttachmentHandler – failed uploads', () => {
	const statusFile = new File( [ 'status' ], 'system-status.txt', { type: 'text/plain' } );
	const logFile = new File( [ 'debug' ], 'debug.log', { type: 'text/plain' } );

	const sendFiles = async ( files: File[] ) => {
		const { result } = renderHook( () => useAttachmentHandler() );
		await act( async () => result.current.handleFileUpload( files ) );
		await act( async () => result.current.sendAttachments() );
		return result;
	};

	it( 'keeps a file Zendesk turns down out of the chat and in the previews', async () => {
		mockAttachFileToConversation.mockResolvedValueOnce( { ok: false, status: 413 } );

		const result = await sendFiles( [ statusFile ] );

		expect( mockAddMessage ).not.toHaveBeenCalled();
		expect( mockTrackEvent ).not.toHaveBeenCalledWith(
			'send_message_attachment',
			expect.anything()
		);
		expect( mockTrackEvent ).toHaveBeenCalledWith( 'send_message_attachment_failed', {
			type: 'text/plain',
			status: 413,
		} );
		expect( getPreviewFiles( result.current.attachmentPreviews ) ).toEqual( [ statusFile ] );
		expect( result.current.uploadErrorNotice?.message ).toBe(
			"We couldn't send this file. Please try again."
		);
	} );

	it( 'keeps a file whose upload never reaches Zendesk', async () => {
		mockAttachFileToConversation.mockRejectedValueOnce( new TypeError( 'Failed to fetch' ) );

		const result = await sendFiles( [ statusFile ] );

		expect( mockAddMessage ).not.toHaveBeenCalled();
		expect( mockTrackEvent ).toHaveBeenCalledWith( 'send_message_attachment_failed', {
			type: 'text/plain',
		} );
		expect( getPreviewFiles( result.current.attachmentPreviews ) ).toEqual( [ statusFile ] );
		expect( result.current.uploadErrorNotice ).toBeDefined();
	} );

	it( 'sends the files Zendesk accepts and keeps only the others', async () => {
		mockAttachFileToConversation
			.mockResolvedValueOnce( { ok: true, status: 201 } )
			.mockResolvedValueOnce( { ok: false, status: 500 } );

		const result = await sendFiles( [ statusFile, logFile ] );

		expect( mockAddMessage ).toHaveBeenCalledTimes( 1 );
		expect( mockAddMessage ).toHaveBeenCalledWith(
			expect.objectContaining( { altText: 'system-status.txt' } )
		);
		expect( getPreviewFiles( result.current.attachmentPreviews ) ).toEqual( [ logFile ] );
		expect( result.current.uploadErrorNotice?.message ).toBe(
			"We couldn't send this file. Please try again."
		);
	} );

	it( 'says "these files" when more than one fails', async () => {
		mockAttachFileToConversation
			.mockResolvedValueOnce( { ok: false, status: 401 } )
			.mockResolvedValueOnce( { ok: false, status: 401 } );

		const result = await sendFiles( [ statusFile, logFile ] );

		expect( getPreviewFiles( result.current.attachmentPreviews ) ).toEqual( [
			statusFile,
			logFile,
		] );
		expect( result.current.uploadErrorNotice?.message ).toBe(
			"We couldn't send these files. Please try again."
		);
	} );

	it( 'clears the notice once the file goes through', async () => {
		mockAttachFileToConversation.mockResolvedValueOnce( { ok: false, status: 401 } );
		const result = await sendFiles( [ statusFile ] );
		expect( result.current.uploadErrorNotice ).toBeDefined();

		await act( async () => result.current.sendAttachments() );

		expect( result.current.uploadErrorNotice ).toBeUndefined();
		expect( result.current.attachmentPreviews ).toBeNull();
		expect( mockAddMessage ).toHaveBeenCalledWith(
			expect.objectContaining( { altText: 'system-status.txt' } )
		);
	} );
} );

describe( 'useAttachmentHandler – chat token', () => {
	const withContext = ( overrides: Record< string, unknown > ) =>
		( useOdieAssistantContext as Mock ).mockReturnValue( {
			...( useOdieAssistantContext as Mock )(),
			...overrides,
		} );

	it( 'requests the token for a user without paid support who has an open human chat', () => {
		withContext( { isUserEligibleForPaidSupport: false, hasOpenZendeskChat: true } );

		renderHook( () => useAttachmentHandler() );

		expect( mockUseAuthenticateZendeskMessaging ).toHaveBeenLastCalledWith( true, 'messenger' );
	} );

	it( 'does not request it for a user without paid support or an open human chat', () => {
		withContext( { isUserEligibleForPaidSupport: false, hasOpenZendeskChat: false } );

		renderHook( () => useAttachmentHandler() );

		expect( mockUseAuthenticateZendeskMessaging ).toHaveBeenLastCalledWith( false, 'messenger' );
	} );
} );

describe( 'useAttachmentHandler – messaging integration', () => {
	it( "uploads files on the chat's messaging integration", async () => {
		( useOdieAssistantContext as Mock ).mockReturnValue( {
			...( useOdieAssistantContext as Mock )(),
			zendeskIntegrationKey: 'woo',
		} );
		const { result } = renderHook( () => useAttachmentHandler() );
		const file = new File( [ 'status' ], 'system-status.txt', { type: 'text/plain' } );

		await act( async () => result.current.handleFileUpload( [ file ] ) );
		await act( async () => result.current.sendAttachments() );

		await waitFor( () => {
			expect( mockAttachFileToConversation ).toHaveBeenCalledWith(
				expect.objectContaining( { file, integrationKey: 'woo' } )
			);
		} );
	} );
} );

describe( 'useAttachmentHandler – files for the AI', () => {
	const file = new File( [ 'status' ], 'status.txt', { type: 'text/plain' } );

	const mockAiChat = ( areAgentFilesEnabled = true ) =>
		( useOdieAssistantContext as Mock ).mockReturnValue( {
			trackEvent: mockTrackEvent,
			addMessage: mockAddMessage,
			areAgentFilesEnabled,
			chat: { conversationId: null, provider: 'odie' },
		} );

	it.each( [
		{ areFilesEnabled: true, canUseAgent: true, isShown: true },
		{ areFilesEnabled: false, canUseAgent: true, isShown: false },
		{ areFilesEnabled: true, canUseAgent: false, isShown: false },
	] )(
		'shows the button: $isShown, with files enabled: $areFilesEnabled and the agent available: $canUseAgent',
		( { areFilesEnabled, canUseAgent, isShown } ) => {
			mockCanUseAgent = canUseAgent;
			mockAiChat( areFilesEnabled );

			const { result } = renderHook( () => useAttachmentHandler() );

			expect( !! result.current.showAttachmentButton ).toBe( isShown );
		}
	);

	it( 'does not show the button on a site that uses the Help Center proxy', () => {
		mockCanUseAgent = true;
		mockCanAccessWpcomApis = false;
		mockAiChat();

		const { result } = renderHook( () => useAttachmentHandler() );

		expect( !! result.current.showAttachmentButton ).toBe( false );
	} );

	it( 'does not show the button in a logged-out chat', () => {
		mockCanUseAgent = true;
		mockIsLoggedOutSession = true;
		mockAiChat();

		const { result } = renderHook( () => useAttachmentHandler() );

		expect( !! result.current.showAttachmentButton ).toBe( false );
	} );

	it( 'rejects a file the AI cannot read', async () => {
		mockCanUseAgent = true;
		mockAiChat();
		const { result } = renderHook( () => useAttachmentHandler() );

		await act( async () =>
			result.current.handleFileUpload( [
				new File( [ 'pdf' ], 'invoice.pdf', { type: 'application/pdf' } ),
			] )
		);

		expect( result.current.attachmentPreviews ).toBeNull();
		expect( result.current.badFormatNotice ).toBeDefined();
	} );

	it( 'adds nothing to more files than the AI accepts, kept from a chat with a person', async () => {
		const makeFiles = ( prefix: string ) =>
			[ 1, 2, 3, 4, 5 ].map(
				( index ) => new File( [ '' ], `${ prefix }${ index }.txt`, { type: 'text/plain' } )
			);
		const { result, rerender } = renderHook( () => useAttachmentHandler() );
		await act( async () => result.current.handleFileUpload( makeFiles( 'old' ) ) );
		mockCanUseAgent = true;
		mockAiChat();
		rerender();

		await act( async () => result.current.handleFileUpload( makeFiles( 'new' ) ) );

		expect( getPreviewFiles( result.current.attachmentPreviews ) ).toHaveLength( 5 );
	} );

	it( 'keeps the files and shows a notice when the upload fails', async () => {
		mockCanUseAgent = true;
		mockAiChat();
		mockUploadAgentFiles.mockRejectedValueOnce( new Error( '403' ) );
		const { result } = renderHook( () => useAttachmentHandler() );
		await act( async () => result.current.handleFileUpload( [ file ] ) );

		let uploaded;
		await act( async () => {
			uploaded = await result.current.uploadFilesToAgent();
		} );

		expect( uploaded ).toBeNull();
		expect( getPreviewFiles( result.current.attachmentPreviews ) ).toEqual( [ file ] );
		expect( result.current.uploadErrorNotice ).toBeDefined();
	} );

	it( 'uploads once when the message is submitted twice', async () => {
		mockCanUseAgent = true;
		mockAiChat();
		mockUploadAgentFiles.mockResolvedValue( [ { name: 'status.txt', uri: 'a/status.txt' } ] );
		const { result } = renderHook( () => useAttachmentHandler() );
		await act( async () => result.current.handleFileUpload( [ file ] ) );

		let uploads;
		await act( async () => {
			uploads = await Promise.all( [
				result.current.uploadFilesToAgent(),
				result.current.uploadFilesToAgent(),
			] );
		} );

		expect( uploads ).toEqual( [ [ { name: 'status.txt', uri: 'a/status.txt' } ], null ] );
		expect( mockUploadAgentFiles ).toHaveBeenCalledTimes( 1 );
	} );
} );
