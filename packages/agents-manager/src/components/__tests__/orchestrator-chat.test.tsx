import { BASIC_CATALOG_ID } from '@automattic/ai-ui-renderer/capabilities';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { type Mock, vi } from 'vitest';
import { getShownInteractiveUiDataModel } from '../../interactive-ui/session';
import { takeActionOrigin } from '../../utils/action-origin';
import { getSessionId } from '../../utils/agent-session';
import {
	bindToNavigationTarget,
	bindToOpenCanvas,
	blockCurrentRequest,
	clearCanvasBinding,
	getBlockingMove,
	startNewUserRequest,
} from '../../utils/canvas-binding';
import { bindToEditorPath } from '../../utils/canvas-guard';
import * as convertToolMessages from '../../utils/convert-tool-messages-to-components';
import * as externalContext from '../../utils/external-context';
import { markNextPromptSource } from '../../utils/prompt-source';
import { recordAgentsManagerTracksEvent, recordBigSkyTracksEvent } from '../../utils/tracks';
import OrchestratorChat from '../orchestrator-chat';
import type { InteractiveUiPresentation } from '../../interactive-ui/use-interactive-ui';
import type { DataPart, TaskState, TaskUpdate } from '@automattic/agenttic-client';
import type { Suggestion } from '@automattic/agenttic-ui';
import type { ComponentProps } from 'react';

const mockUseAgentChat = vi.fn();
const mockUpdateSessionId = vi.fn();
const mockReplaceMessages = vi.fn();
let mockManagerHasAgent = true;
let mockConversationHistory: Array< {
	role: string;
	messageId?: string;
	parts: Array< Record< string, unknown > >;
} > = [];
let mockAgentChatConfig: { onTaskUpdate?: ( update: TaskUpdate ) => Promise< void > } | undefined;
let mockConversationConfig:
	| {
			onSuccess?: (
				messages: Array< {
					messageId: string;
					role: 'user' | 'agent';
					parts: Array< { type: 'text'; text: string } >;
					kind: 'message';
				} >,
				sessionId: string,
				isStale?: boolean
			) => void;
			waitForReply?: boolean;
			onRetry?: ( question: string ) => void;
			onResume?: (
				toolResults: Array< Record< string, unknown > >,
				turnToolCalls: Array< Record< string, unknown > >
			) => Promise< boolean >;
	  }
	| undefined;
const mockUseRegenerateAction = vi.fn();
const mockUseCheckpointAction = vi.fn();
const mockUseConversation = vi.fn();
const mockUseImageUpload = vi.fn();
const mockIsReaderChatAgent = vi.fn();
let mockAgentConfig: {
	agentId: string;
	sessionId?: string;
	onTaskUpdate?: ( update: TaskUpdate ) => Promise< void >;
} = {
	agentId: 'wp-orchestrator',
};
let mockTabSessionId: string | undefined = 'session-id';
let mockSiteKey = 'site-1';
let mockCurrentUserId: number | undefined = 1;
const mockInvalidateCheckpointAction = vi.fn();
const mockInvalidatedCheckpointIds = new Set< string >();
const mockRevertedCheckpointIds = new Set< string >();
const mockSetCheckpointActionReverted = vi.fn(
	( checkpointId: string, isReverted: boolean ): boolean => {
		const wasReverted = mockRevertedCheckpointIds.has( checkpointId );
		if ( isReverted ) {
			mockRevertedCheckpointIds.add( checkpointId );
		} else {
			mockRevertedCheckpointIds.delete( checkpointId );
		}
		return wasReverted !== isReverted;
	}
);
let mockSelectedBlockType: string | undefined;
let mockSelectedBlockClientId: string | undefined;
let mockBlockEditorStoreThrows = false;
// Simulates Agenttic's floating truncation in the `AgentChat` mock.
let mockRenderedSuggestionsLimit: number | undefined;
let mockOpenPost: { id?: number | string; type?: string; title?: string } | null = null;

let mockHasEditorRedo = false;
let mockEditorBlocks: unknown[] = [];
const mockDataStoreSubscribers = new Set< () => void >();

const mockSelectDataStore = ( storeName: string ) => {
	if ( storeName === 'core/editor' ) {
		return {
			hasEditorRedo: () => mockHasEditorRedo,
			// The open canvas, read by the component's own `useSelect` and by
			// `canvas-binding` through `select` — the same object, so the two can
			// never disagree about what is open.
			getCurrentPostId: () => mockOpenPost?.id,
			getCurrentPostType: () => mockOpenPost?.type,
			getEditedPostAttribute: ( attribute: string ) =>
				attribute === 'title' ? mockOpenPost?.title : undefined,
		};
	}
	if ( storeName === 'core/block-editor' ) {
		if ( mockBlockEditorStoreThrows ) {
			throw new Error( 'Block editor store unavailable' );
		}
		return {
			getSelectedBlock: () => ( mockSelectedBlockType ? { name: mockSelectedBlockType } : null ),
			getSelectedBlockClientId: () => mockSelectedBlockClientId ?? null,
			getBlocks: () => mockEditorBlocks,
		};
	}
	return {};
};

function mockGetCheckpointIdForMessage( message: {
	content?: Array< { text?: string } >;
} ): string | null {
	try {
		const parsed = JSON.parse( message.content?.[ 0 ]?.text ?? '' );
		if (
			parsed.tool_id !== 'big_sky__apply_block_edits' &&
			parsed.tool_id !== 'wpcom__update_block_content'
		) {
			return null;
		}
		return parsed.data?.calypsoCheckpointId ?? parsed.tool_call_id ?? null;
	} catch {
		return null;
	}
}

const mockCheckpointActions = () => {
	let getCheckpointActionState:
		( ( checkpointId: string ) => 'disabled' | 'enabled' | 'hidden' ) | undefined;
	const getActions = ( message: { content?: Array< { text?: string } > } ) => {
		const checkpointId = mockGetCheckpointIdForMessage( message );
		if ( ! checkpointId ) {
			return [];
		}

		const actionState = mockInvalidatedCheckpointIds.has( checkpointId )
			? 'hidden'
			: ( getCheckpointActionState?.( checkpointId ) ?? 'enabled' );
		const canAct = actionState === 'enabled';
		const isReverted = mockRevertedCheckpointIds.has( checkpointId );
		const showDisabledAction = actionState === 'disabled';
		let label = canAct ? 'Updated and Undo' : 'Updated';
		if ( isReverted ) {
			label = canAct ? 'Reverted and Redo' : 'Reverted';
		}
		return [
			{
				type: 'component',
				id: 'checkpoint',
				label,
				component: () => null,
				componentProps: {
					initiallyReverted: isReverted,
					...( showDisabledAction && { disabled: true } ),
					...( canAct && { onUndo: vi.fn(), onRedo: vi.fn() } ),
				},
				order: 1,
			},
		];
	};
	mockUseCheckpointAction.mockImplementation(
		(
			_registerMessageActions: unknown,
			_checkpoint: unknown,
			nextGetCheckpointActionState?: ( checkpointId: string ) => 'disabled' | 'enabled' | 'hidden'
		) => {
			getCheckpointActionState = nextGetCheckpointActionState;
			return getActions;
		}
	);
};

const mockAgentChat = vi.fn(
	( {
		onSuggestionClick,
		onSubmit,
		onAbort,
		error,
		inputValue,
		onInputChange,
		emptyViewSuggestions = [],
		onContextCardAction,
	}: {
		messages?: unknown[];
		pinnedContent?: unknown;
		emptyViewContent?: unknown;
		emptyViewHeading?: string;
		alternativeFooter?: unknown;
		onSuggestionClick: (
			suggestion: Suggestion | string,
			availableSuggestions?: Suggestion[]
		) => void;
		onSubmit: ( message: string ) => void;
		onAbort?: () => void;
		error?: string | null;
		inputValue?: string;
		onInputChange?: ( value: string ) => void;
		emptyViewSuggestions?: Suggestion[];
		onSuggestionsRendered?: ( shown: Suggestion[] ) => void;
		isLoadingConversation?: boolean;
		onContextCardAction?: (
			card: { id: string },
			action: { label: string; prompt: string; type: 'submit' }
		) => void;
	} ) => (
		<>
			<button
				onClick={ () => {
					const suggestion = {
						id: 'simplify-text',
						label: 'Simplify text',
						prompt: 'Simplify this text to make it easier to read',
					};
					onSuggestionClick( suggestion, [ suggestion ] );
				} }
			>
				Click suggestion
			</button>
			<button
				onClick={ () => {
					const suggestion = {
						id: 'check-grammar',
						label: 'Check grammar',
						prompt: 'Check the grammar and spelling of this text',
					};
					onSuggestionClick( suggestion, [ suggestion ] );
				} }
			>
				Click block suggestion
			</button>
			<button
				onClick={ () => {
					const option = {
						id: 'formal',
						label: 'Formal',
						value: 'Change the tone of this text to be more formal',
					};
					const selectedSuggestion = {
						id: 'change-tone',
						label: 'Change tone Formal',
						prompt: option.value,
					};
					const availableSuggestion = {
						id: 'change-tone',
						label: 'Change tone',
						prompt: '',
						options: [ option ],
					};
					onSuggestionClick( selectedSuggestion, [ availableSuggestion ] );
				} }
			>
				Click block dropdown suggestion
			</button>
			<button
				onClick={ () => {
					const option = {
						id: 'seo-title',
						label: 'Title',
						value: 'Generate an SEO title for this post',
					};
					const selectedSuggestion = {
						id: 'seo-enhancer',
						label: 'SEO Enhancer Title',
						prompt: option.value,
					};
					const availableSuggestion = {
						id: 'seo-enhancer',
						label: 'SEO Enhancer',
						prompt: '',
						options: [ option ],
					};
					onSuggestionClick( selectedSuggestion, [ availableSuggestion ] );
				} }
			>
				Click post dropdown suggestion
			</button>
			<button
				onClick={ () =>
					onSuggestionClick( {
						id: 'get-feedback',
						label: 'Get feedback Proofread',
						prompt: 'Proofread this saved post',
					} )
				}
			>
				Click feedback dropdown without context
			</button>
			<button onClick={ () => onSuggestionClick( 'Check the grammar and spelling of this text' ) }>
				Click string suggestion
			</button>
			<button
				onClick={ () =>
					onSuggestionClick( {
						id: 'weekly-brief',
						label: 'Walk me through the attached weekly brief',
						prompt: 'Walk me through the attached weekly brief',
						autoSubmit: true,
					} )
				}
			>
				Click auto-submit suggestion
			</button>
			<button onClick={ () => onInputChange?.( 'Describe these images' ) }>Type message</button>
			<button onClick={ () => onInputChange?.( 'Describe these images ' ) }>
				Type padded message
			</button>
			<button onClick={ () => onSubmit( 'Describe these images' ) }>Submit message</button>
			<button onClick={ () => onSubmit( ' /credits ' ) }>Submit credits command</button>
			<button
				onClick={ () =>
					onContextCardAction?.(
						{ id: 'card-1' },
						{ label: 'Ask', prompt: 'From the context card', type: 'submit' }
					)
				}
			>
				Submit context card
			</button>
			<button onClick={ () => onAbort?.() }>Stop</button>
			{ error && <div data-testid="chat-error">{ error }</div> }
			<div data-testid="input-value">{ inputValue }</div>
			<ul data-testid="empty-view-suggestions">
				{ emptyViewSuggestions.map( ( suggestion ) => (
					<li key={ suggestion.id }>
						<button
							type="button"
							onClick={ () => onSuggestionClick( suggestion, emptyViewSuggestions ) }
						>
							{ suggestion.label }
						</button>
					</li>
				) ) }
			</ul>
		</>
	)
);

vi.mock( '@automattic/agenttic-client', () => ( {
	extractToolCallsFromMessage: ( message: { parts: Array< { type: string; data?: object } > } ) =>
		message.parts.filter(
			( { type, data } ) =>
				type === 'data' &&
				!! data &&
				'toolCallId' in data &&
				'toolId' in data &&
				'arguments' in data
		),
	getAgentManager: () => ( {
		updateSessionId: mockUpdateSessionId,
		hasAgent: () => mockManagerHasAgent,
		isTurnInFlight: () => false,
		getConversationHistory: () => mockConversationHistory,
		replaceMessages: mockReplaceMessages,
	} ),
	useAgentChat: ( config: typeof mockAgentChatConfig ) => {
		mockAgentChatConfig = config;
		return mockUseAgentChat();
	},
} ) );
vi.mock( '@wordpress/components', () => ( {
	Button: 'button',
	VisuallyHidden: 'div',
} ) );
vi.mock( '@wordpress/data', async () => {
	const { useEffect, useReducer, useRef } =
		await vi.importActual< typeof import( 'react' ) >( 'react' );

	return {
		select: ( storeName: string ) => mockSelectDataStore( storeName ),
		useSelect: ( mapSelect: ( select: ( storeName: string ) => object ) => unknown ) => {
			const selectorRef = useRef( mapSelect );
			selectorRef.current = mapSelect;
			const selectedValue = mapSelect( mockSelectDataStore );
			const selectedValueRef = useRef( selectedValue );
			selectedValueRef.current = selectedValue;
			const [ , forceRender ] = useReducer( ( count: number ) => count + 1, 0 );

			useEffect( () => {
				const updateSelectedValue = () => {
					const nextValue = selectorRef.current( mockSelectDataStore );
					if ( ! Object.is( selectedValueRef.current, nextValue ) ) {
						selectedValueRef.current = nextValue;
						forceRender();
					}
				};
				mockDataStoreSubscribers.add( updateSelectedValue );
				return () => {
					mockDataStoreSubscribers.delete( updateSelectedValue );
				};
			}, [] );

			return selectedValue;
		},
	};
} );
vi.mock(
	'@wordpress/element',
	async () => await vi.importActual< typeof import( 'react' ) >( 'react' )
);
vi.mock( '@wordpress/i18n', () => ( { __: ( text: string ) => text } ) );
vi.mock( 'react-router-dom', () => ( {
	useNavigate: () => vi.fn(),
} ) );
vi.mock( '../../contexts', async () => {
	const { saveSessionId } = await vi.importActual< typeof import( '../../utils/agent-session' ) >(
		'../../utils/agent-session'
	);
	return {
		useAgentsManagerContext: () => ( {
			agentConfig: {
				...mockAgentConfig,
				onSessionIdChange: ( sessionId: string ) => saveSessionId( sessionId, 'wp-orchestrator' ),
			},
			getTabSessionId: () => mockTabSessionId ?? '',
			siteKey: mockSiteKey,
			currentUser: mockCurrentUserId === undefined ? undefined : { ID: mockCurrentUserId },
		} ),
	};
} );
const mockRegisteredActions: Record< string, unknown > = {};
vi.mock( '../../hooks/custom-actions', () => ( {
	useRegisterCustomActions: ( actions: Record< string, unknown > ) =>
		Object.assign( mockRegisteredActions, actions ),
} ) );
vi.mock( '../../utils/tracks', () => ( {
	recordBigSkyTracksEvent: vi.fn(),
	recordAgentsManagerTracksEvent: vi.fn(),
} ) );
vi.mock( '../../hooks/use-abilities-registration', () => ( { default: () => {} } ) );
vi.mock( '../../hooks/use-conversation', () => ( {
	default: ( config: typeof mockConversationConfig ) => {
		mockConversationConfig = config;
		return mockUseConversation( config );
	},
} ) );
vi.mock( '../../hooks/use-checkpoint-action', () => ( {
	__esModule: true,
	default: ( ...args: unknown[] ) => mockUseCheckpointAction( ...args ),
	getCheckpointIdForMessage: mockGetCheckpointIdForMessage,
	isCheckpointActionInvalidated: ( checkpointId: string ) =>
		mockInvalidatedCheckpointIds.has( checkpointId ),
	invalidateCheckpointAction: ( checkpointId: string ) => {
		mockInvalidatedCheckpointIds.add( checkpointId );
		mockInvalidateCheckpointAction( checkpointId );
	},
	setCheckpointActionReverted: ( checkpointId: string, isReverted: boolean ) =>
		mockSetCheckpointActionReverted( checkpointId, isReverted ),
} ) );
vi.mock( '../../hooks/use-feedback-action', () => ( {
	default: () => ( {
		showFeedbackInput: false,
		submitFeedbackText: vi.fn(),
		resetFeedback: vi.fn(),
		getFeedbackActionsForMessage: () => [],
	} ),
} ) );
vi.mock( '../../hooks/use-regenerate-action', () => ( {
	__esModule: true,
	default: ( config: unknown ) => mockUseRegenerateAction( config ),
} ) );
vi.mock( '../../hooks/use-copy-action', () => ( { default: () => () => [] } ) );
vi.mock( '../../hooks/use-image-upload', () => ( {
	useImageUpload: () => mockUseImageUpload(),
} ) );
vi.mock( '../../hooks/use-sources-action', () => ( { default: () => {} } ) );
const noSiteSetupChecklist = {
	isLoading: false,
	variant: null,
	items: [],
	focusHeaderOnMount: false,
};
const mockUseSiteSetupChecklist = vi.fn( (): unknown => noSiteSetupChecklist );
vi.mock( '../../hooks/use-site-setup-checklist', () => ( {
	__esModule: true,
	default: () => mockUseSiteSetupChecklist(),
} ) );
vi.mock( '../site-setup-checklist', () => ( {
	__esModule: true,
	default: ( props: { variant: string } ) => (
		<div data-testid={ `site-setup-checklist-${ props.variant }` } />
	),
} ) );
// Returns `undefined` after a mock reset, which the wrapper reads as allowed.
const mockCreditsBeforeSubmit = vi.fn( (): boolean | undefined => true );
const mockCreditsVisibility = vi.fn();
const mockCreditsNoticeVisibility = vi.fn();
const mockTakeRefusalCode = vi.fn( (): string | undefined => undefined );
const mockCreditsNotice = vi.fn( (): unknown => undefined );
let mockCreditsCommand: unknown;
const mockRefusalNotice = vi.fn( (): unknown => undefined );
const mockTopUpConfirmationNotice = vi.fn( (): unknown => undefined );
let mockCreditsOnTryAgain: ( ( message: string ) => void ) | undefined;
let mockCreditsOnShowCredits: ( () => void ) | undefined;
const mockCreditsOnTaskUpdate = vi.fn();
// One visit per site, as the real hook gives, each bound to its site.
const mockCreditsVisits = new Map< string, { onTaskUpdate: ( update: TaskUpdate ) => void } >();
vi.mock( '../../hooks/use-credits', () => ( {
	useCreditsVisit: () => {
		const siteKey = mockSiteKey;

		if ( ! mockCreditsVisits.has( siteKey ) ) {
			mockCreditsVisits.set( siteKey, {
				onTaskUpdate: ( update ) => mockCreditsOnTaskUpdate( update, siteKey ),
			} );
		}

		return mockCreditsVisits.get( siteKey );
	},
	useCredits: ( {
		isOpen,
		isNoticeVisible,
		onTryAgain,
		onShowCredits,
	}: {
		isOpen: boolean;
		isNoticeVisible: boolean;
		onTryAgain?: ( message: string ) => void;
		onShowCredits?: () => void;
	} ) => {
		mockCreditsVisibility( isOpen );
		mockCreditsNoticeVisibility( isNoticeVisible );
		mockCreditsOnTryAgain = onTryAgain;
		mockCreditsOnShowCredits = onShowCredits;
		return {
			beforeSubmit: () => mockCreditsBeforeSubmit() !== false,
			takeRefusalCode: mockTakeRefusalCode,
			notice: mockCreditsNotice(),
			creditsCommand: mockCreditsCommand,
			refusalNotice: mockRefusalNotice(),
			topUpConfirmationNotice: mockTopUpConfirmationNotice(),
		};
	},
} ) );
vi.mock( '../../utils/convert-tool-messages-to-components', () => ( {
	__esModule: true,
	default: vi.fn( ( { messages }: { messages: unknown[] } ) => messages ),
} ) );
vi.mock( '../../utils/external-context', () => ( {
	consumeNextMessageExternalContextEntries: vi.fn(),
	removeExternalContextCard: vi.fn(),
	removeExternalContextEntry: vi.fn(),
} ) );
vi.mock( '../../utils/is-reader-chat-agent', () => ( {
	isReaderChatAgent: () => mockIsReaderChatAgent(),
} ) );
vi.mock( '../agent-chat', async () => {
	const { useEffect, useRef } = await vi.importActual< typeof import( 'react' ) >( 'react' );
	// Report the empty-view chips the way Agenttic does: nothing behind the loading
	// skeleton, once per distinct id set, truncated when a test simulates the
	// floating limit.
	const MockAgentChat = ( props: Parameters< typeof mockAgentChat >[ 0 ] ) => {
		const { emptyViewSuggestions = [], isLoadingConversation, onSuggestionsRendered } = props;
		const shown = isLoadingConversation ? [] : emptyViewSuggestions;
		const rendered = mockRenderedSuggestionsLimit
			? shown.slice( 0, mockRenderedSuggestionsLimit )
			: shown;
		const renderedKey = rendered.map( ( suggestion ) => suggestion.id ).join( '|' );
		const lastReportedKeyRef = useRef( '' );
		useEffect( () => {
			if ( renderedKey && renderedKey !== lastReportedKeyRef.current ) {
				lastReportedKeyRef.current = renderedKey;
				onSuggestionsRendered?.( rendered );
			}
			// Keyed on ids alone, like Agenttic's container dedupe.
			// eslint-disable-next-line react-hooks/exhaustive-deps
		}, [ renderedKey ] );
		return mockAgentChat( props );
	};
	return { __esModule: true, default: MockAgentChat };
} );

const chat = ( props: Partial< ComponentProps< typeof OrchestratorChat > > = {} ) => (
	<OrchestratorChat
		emptyViewSuggestions={ [] }
		isDocked={ false }
		isOpen
		suggestionsVisible
		onClose={ vi.fn() }
		onExpand={ vi.fn() }
		chatHeaderOptions={ [] }
		markdownComponents={ {} }
		markdownExtensions={ {} }
		isCompactMode={ false }
		onHasMessagesChange={ vi.fn() }
		{ ...props }
	/>
);

const agentChatReturn = ( overrides: Record< string, unknown > = {} ) => ( {
	addMessage: vi.fn(),
	clearError: vi.fn(),
	messages: [],
	suggestions: [],
	isProcessing: false,
	error: null,
	loadMessages: vi.fn(),
	onSubmit: vi.fn(),
	abortCurrentRequest: vi.fn(),
	clearSuggestions: vi.fn(),
	registerSuggestions: vi.fn(),
	registerMessageActions: vi.fn(),
	unregisterMessageActions: vi.fn(),
	// Mirror production: agenttic hands back a real regenerate handler.
	getRegenerateHandler: vi.fn( () => vi.fn() ),
	progressMessage: null,
	...overrides,
} );

const createImageUpload = ( overrides: Record< string, unknown > = {} ) => ( {
	pendingImages: [],
	uploadingImages: [],
	isUploadingImages: false,
	handleFilesSelected: vi.fn(),
	handleRemoveImage: vi.fn(),
	uploadImagesToWordPress: vi.fn(),
	abortUpload: vi.fn( () => false ),
	...overrides,
} );

const renderWithImageUpload = ( imageUpload: ReturnType< typeof createImageUpload > ) => {
	mockUseImageUpload.mockReturnValue( imageUpload );
	return render( chat() );
};

// Show-component fixtures shared by the retention tests.
const SHOW_COMPONENT_CONTENT = JSON.stringify( {
	tool_id: 'big_sky__show_component',
	tool_call_id: 'title-picker-call',
	data: { type: 'titlePicker', summary: 'Optimize title' },
} );

const userMessage = {
	id: 'user-1',
	role: 'user',
	content: [ { type: 'text', text: 'Optimize the title' } ],
	timestamp: 0,
	archived: false,
	showIcon: true,
};

const showComponentMessage = ( id: string, content: string = SHOW_COMPONENT_CONTENT ) => ( {
	id,
	role: 'agent',
	content: [ { type: 'text', text: content } ],
	timestamp: 1,
	archived: false,
	showIcon: true,
} );

const createCheckpointMessage = (
	id: string,
	checkpointId: string,
	changeType?: 'text-content'
) => ( {
	id,
	role: 'agent',
	content: [
		{
			type: 'text',
			text: JSON.stringify( {
				tool_id: 'big_sky__apply_block_edits',
				tool_call_id: checkpointId,
				data: {
					result: {
						success: true,
						outcome: 'updated',
						...( changeType && { changeType } ),
					},
				},
			} ),
		},
	],
	timestamp: 1,
} );

const createJetpackCheckpointResult = ( checkpointId: string ) =>
	JSON.stringify( {
		tool_id: 'wpcom__update_block_content',
		tool_call_id: checkpointId,
		data: {
			result: {
				success: true,
				outcome: 'updated',
				message: 'Updated the selected block.',
			},
			followUpTasks: false,
		},
	} );

const createWorkingCheckpointUpdate = (
	taskId: string,
	checkpointResult: string
): TaskUpdate => ( {
	id: taskId,
	status: { state: 'working' },
	text: checkpointResult,
	final: false,
	kind: 'status',
} );

const createCompletedCheckpointUpdate = ( taskId: string, messageId: string ): TaskUpdate => ( {
	id: taskId,
	status: {
		state: 'completed',
		message: {
			messageId,
			role: 'agent',
			kind: 'message',
			parts: [],
		},
	},
	text: 'The paragraph has been updated.',
	final: true,
	kind: 'status',
} );

const createToolCallPart = (
	toolCallId: string,
	toolId: string = 'big_sky__apply_block_edits'
): DataPart => ( {
	type: 'data',
	data: { toolCallId, toolId, arguments: {} },
} );

const createBlockEditResultPart = ( toolCallId: string ): DataPart => ( {
	type: 'data',
	data: {
		toolCallId,
		toolId: 'big_sky__apply_block_edits',
		result: {
			result: { success: true, outcome: 'updated' },
			returnToAgent: true,
			agentMessage: createCheckpointMessage( toolCallId, toolCallId ).content[ 0 ].text,
		},
	},
} );

const createTaskMessageUpdate = (
	taskId: string,
	state: TaskState,
	role: 'agent' | 'user',
	parts: DataPart[]
): TaskUpdate => ( {
	id: taskId,
	status: {
		state,
		message: { messageId: `${ taskId }-${ state }-${ role }`, role, kind: 'message', parts },
	},
	text: '',
	final: false,
	kind: 'status',
} );

const createSwappableCheckpoint = () => ( {
	getLastEditorState: vi.fn(),
	setCheckpoint: vi.fn(),
	addCheckpointKeys: vi.fn(),
	restoreCheckpoint: vi.fn().mockResolvedValue( undefined ),
	canSwapCheckpoint: vi.fn().mockReturnValue( true ),
	swapCheckpoint: vi.fn().mockResolvedValue( undefined ),
	addNewPageToCheckpoint: vi.fn(),
	addPageRenameToCheckpoint: vi.fn(),
	addPageRemovalToCheckpoint: vi.fn(),
	getLatestUserMessageId: vi.fn(),
	clearCheckpoint: vi.fn(),
	hasCheckpoint: vi.fn().mockReturnValue( true ),
} );

const getDisplayedCheckpointAction = ( messageId: string ) => {
	const messages = mockAgentChat.mock.calls.at( -1 )![ 0 ].messages as Array< {
		id: string;
		actions?: Array< {
			id: string;
			label?: string;
			componentProps?: Record< string, unknown >;
		} >;
	} >;
	return messages
		.find( ( message ) => message.id === messageId )
		?.actions?.find( ( action ) => action.id === 'checkpoint' );
};

const getDisplayedMessage = ( messageId: string ) => {
	const messages = mockAgentChat.mock.calls.at( -1 )![ 0 ].messages as Array< {
		disabled?: boolean;
		id: string;
	} >;
	const message = messages.find( ( displayedMessage ) => displayedMessage.id === messageId );
	if ( ! message ) {
		throw new Error( `Expected message ${ messageId } to be displayed.` );
	}
	return message;
};

const countShowComponentMessages = () => {
	const messages = mockAgentChat.mock.calls.at( -1 )![ 0 ].messages as Array< {
		content?: Array< { text?: string } >;
	} >;
	return messages.filter( ( message ) => {
		const text = message?.content?.[ 0 ]?.text;
		if ( typeof text !== 'string' ) {
			return false;
		}
		try {
			return JSON.parse( text )?.tool_id === 'big_sky__show_component';
		} catch ( _error ) {
			return false;
		}
	} ).length;
};

// The chat imports the interactive UI renderer and its styles on demand, which is slow from a cold
// cache, so load them while the file is collected instead of within a test's timeout.
await Promise.all( [
	import( '@automattic/ai-ui-renderer' ),
	import( '@automattic/ai-ui-renderer/style.scss' ),
] );

describe( 'OrchestratorChat', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		takeActionOrigin( 'open' );
		takeActionOrigin( 'send' );
		mockUseCheckpointAction.mockReturnValue( () => [] );
		// Default getter: contributes no actions.
		mockUseRegenerateAction.mockReturnValue( () => [] );
		mockUseConversation.mockReturnValue( { isLoading: false } );
		mockUseAgentChat.mockReturnValue( agentChatReturn() );
		mockCreditsNotice.mockReturnValue( undefined );
		mockCreditsCommand = undefined;
		mockRefusalNotice.mockReturnValue( undefined );
		mockTopUpConfirmationNotice.mockReturnValue( undefined );
		mockUseImageUpload.mockReturnValue( createImageUpload() );
		mockIsReaderChatAgent.mockReturnValue( false );
		mockAgentConfig = { agentId: 'wp-orchestrator' };
		mockTabSessionId = 'session-id';
		mockSiteKey = 'site-1';
		mockCurrentUserId = 1;
		mockSelectedBlockType = undefined;
		mockSelectedBlockClientId = undefined;
		mockBlockEditorStoreThrows = false;
		mockRenderedSuggestionsLimit = undefined;
		sessionStorage.clear();
		mockManagerHasAgent = true;
		mockConversationHistory = [];
		mockHasEditorRedo = false;
		mockOpenPost = null;
		mockEditorBlocks = [];
		mockDataStoreSubscribers.clear();
		mockInvalidatedCheckpointIds.clear();
		mockRevertedCheckpointIds.clear();
		mockAgentChatConfig = undefined;
		mockConversationConfig = undefined;
	} );

	it.each( [
		[ 'docked', { isOpen: true, isDocked: true }, true ],
		[ 'floating', { isOpen: true, isDocked: false }, true ],
		[ 'compact', { isOpen: false, isDocked: false, isCompactMode: true }, true ],
		[ 'closed', { isOpen: false, isDocked: false, isCompactMode: false }, false ],
		[ 'closed dock', { isOpen: false, isDocked: true, isCompactMode: true }, false ],
	] as const )( 'loads credits only for a visible %s composer', ( _name, options, visible ) => {
		render( chat( options ) );
		expect( mockCreditsVisibility ).toHaveBeenLastCalledWith( visible );
	} );

	it.each( [
		[ 'docked', { isOpen: true, isDocked: true }, true ],
		[ 'floating', { isOpen: true, isDocked: false }, true ],
		[ 'compact', { isOpen: false, isDocked: false, isCompactMode: true }, false ],
		[ 'closed', { isOpen: false, isDocked: false, isCompactMode: false }, false ],
	] as const )(
		'tells credits whether the %s chat draws the notice',
		( _name, options, visible ) => {
			render( chat( options ) );
			expect( mockCreditsNoticeVisibility ).toHaveBeenLastCalledWith( visible );
		}
	);

	it( 'resumes a reply still streaming when the chat mounts again', () => {
		render( chat() );

		expect( mockAgentChatConfig ).toEqual( expect.objectContaining( { resumeOnRemount: true } ) );
	} );

	it( 'sends each task update to credits with the visit its request was sent in', async () => {
		const update = { id: 'task', status: { state: 'completed' }, final: true } as TaskUpdate;
		const { rerender } = render( chat() );
		// Agenttic keeps the `onTaskUpdate` a request was sent with.
		const sentOnFirstSite = mockAgentChatConfig?.onTaskUpdate;

		mockSiteKey = 'site-2';
		rerender( chat() );
		await act( async () => sentOnFirstSite?.( update ) );

		expect( mockCreditsOnTaskUpdate ).toHaveBeenCalledWith( update, 'site-1' );
	} );

	it( 'forwards a provider’s task observer error unchanged', async () => {
		const error = new Error( 'provider observer failed' );
		mockAgentConfig = { ...mockAgentConfig, onTaskUpdate: vi.fn().mockRejectedValue( error ) };
		render( chat() );

		await expect(
			mockAgentChatConfig?.onTaskUpdate?.( {
				id: 'task',
				status: { state: 'working' },
			} as TaskUpdate )
		).rejects.toBe( error );
	} );

	it( 'ignores a conversation result for a discarded agent', () => {
		mockManagerHasAgent = false;
		render( chat() );

		const { onSuccess } = mockUseConversation.mock.calls.at( -1 )![ 0 ] as {
			onSuccess: ( messages: unknown[], sessionId: string ) => void;
		};
		act( () => {
			onSuccess( [], 'canonical-session-id' );
		} );

		expect( mockUpdateSessionId ).not.toHaveBeenCalled();
		expect( getSessionId( 'wp-orchestrator' ) ).toBe( '' );
	} );

	it( 'keeps the live history when it is newer than the fetched conversation', () => {
		const loadMessages = vi.fn();
		mockUseAgentChat.mockReturnValue( agentChatReturn( { loadMessages } ) );
		render( chat() );

		const { onSuccess } = mockUseConversation.mock.calls.at( -1 )![ 0 ] as {
			onSuccess: ( messages: unknown[], sessionId: string, isStale: boolean ) => void;
		};
		act( () => {
			onSuccess( [], 'canonical-session-id', true );
		} );

		expect( loadMessages ).not.toHaveBeenCalled();
		expect( getSessionId( 'wp-orchestrator' ) ).toBe( 'canonical-session-id' );
	} );

	it( 'saves the server’s canonical session ID as the tab session', () => {
		render( chat() );

		const { onSuccess } = mockUseConversation.mock.calls.at( -1 )![ 0 ] as {
			onSuccess: ( messages: unknown[], sessionId: string ) => void;
		};
		act( () => {
			onSuccess( [], 'canonical-session-id' );
		} );

		expect( getSessionId( 'wp-orchestrator' ) ).toBe( 'canonical-session-id' );
	} );

	it( 'dispatches the inline suggestion event when an Agenttic suggestion is clicked', () => {
		const listener = vi.fn();
		window.addEventListener( 'big-sky-inline-suggestion-click', listener );

		render( chat() );

		fireEvent.click( screen.getByText( 'Click suggestion' ) );

		expect( listener ).toHaveBeenCalledTimes( 1 );
		expect( ( listener.mock.calls[ 0 ][ 0 ] as CustomEvent ).detail ).toEqual( {
			value: 'Simplify this text to make it easier to read',
			autoSubmit: false,
			suggestionId: 'simplify-text',
		} );
		expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith(
			'jetpack_big_sky_chat_suggestion_click',
			{
				suggestion_text: 'Simplify this text to make it easier to read',
				suggestion_id: 'simplify-text',
				available_suggestions: '|simplify-text|',
			}
		);

		window.removeEventListener( 'big-sky-inline-suggestion-click', listener );
	} );

	it( 'dispatches and tracks the AI Editorial Review suggestion ID once', () => {
		const listener = vi.fn();
		window.addEventListener( 'big-sky-inline-suggestion-click', listener );
		const suggestion = {
			id: 'ai-editorial-review',
			label: 'Editorial Review',
			prompt: 'Run an AI Editorial Review',
		};

		render( chat( { emptyViewSuggestions: [ suggestion ] } ) );
		vi.mocked( recordBigSkyTracksEvent ).mockClear();

		fireEvent.click( screen.getByRole( 'button', { name: 'Editorial Review' } ) );

		expect( listener ).toHaveBeenCalledTimes( 1 );
		expect( ( listener.mock.calls[ 0 ][ 0 ] as CustomEvent ).detail ).toEqual( {
			value: 'Run an AI Editorial Review',
			autoSubmit: false,
			suggestionId: 'ai-editorial-review',
		} );
		expect( recordBigSkyTracksEvent ).toHaveBeenCalledTimes( 1 );
		expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith(
			'jetpack_big_sky_chat_suggestion_click',
			{
				suggestion_text: 'Run an AI Editorial Review',
				suggestion_id: 'ai-editorial-review',
				available_suggestions: '|ai-editorial-review|',
			}
		);

		window.removeEventListener( 'big-sky-inline-suggestion-click', listener );
	} );

	it( 'dispatches the inline suggestion event when Agenttic passes a prompt string', () => {
		const listener = vi.fn();
		window.addEventListener( 'big-sky-inline-suggestion-click', listener );

		render( chat() );

		fireEvent.click( screen.getByText( 'Click string suggestion' ) );

		expect( listener ).toHaveBeenCalledTimes( 1 );
		expect( ( listener.mock.calls[ 0 ][ 0 ] as CustomEvent ).detail ).toEqual( {
			value: 'Check the grammar and spelling of this text',
			autoSubmit: false,
		} );

		window.removeEventListener( 'big-sky-inline-suggestion-click', listener );
	} );

	it( 'flags auto-submit suggestions so the input is not repopulated', () => {
		const listener = vi.fn();
		window.addEventListener( 'big-sky-inline-suggestion-click', listener );

		render( chat() );

		fireEvent.click( screen.getByText( 'Click auto-submit suggestion' ) );

		// The event still fires so click listeners (e.g. the Jetpack sidebar hiding the
		// clicked chip) keep working, but it carries `autoSubmit` so the input listener
		// skips repopulating the composer the AgentUI already submitted and cleared.
		expect( listener ).toHaveBeenCalledTimes( 1 );
		expect( ( listener.mock.calls[ 0 ][ 0 ] as CustomEvent ).detail ).toEqual( {
			value: 'Walk me through the attached weekly brief',
			autoSubmit: true,
			suggestionId: 'weekly-brief',
		} );
		expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith(
			'jetpack_big_sky_chat_suggestion_click',
			expect.objectContaining( { suggestion_id: 'weekly-brief' } )
		);

		window.removeEventListener( 'big-sky-inline-suggestion-click', listener );
	} );

	it( 'records block context on a regular block suggestion', () => {
		mockSelectedBlockType = 'core/paragraph';
		const listener = vi.fn();
		window.addEventListener( 'big-sky-inline-suggestion-click', listener );

		render(
			chat( {
				useSuggestions: () => ( {
					suggestions: [
						{
							id: 'check-grammar',
							label: 'Check grammar',
							prompt: 'Check the grammar and spelling of this text',
						},
					],
					replaceEmptyViewSuggestions: true,
				} ),
			} )
		);
		vi.mocked( recordBigSkyTracksEvent ).mockClear();

		fireEvent.click( screen.getByText( 'Click block suggestion' ) );

		expect( recordBigSkyTracksEvent ).toHaveBeenCalledTimes( 1 );
		expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith(
			'jetpack_big_sky_chat_suggestion_click',
			{
				suggestion_text: 'Check the grammar and spelling of this text',
				suggestion_id: 'check-grammar',
				available_suggestions: '|check-grammar|',
				block_type: 'core/paragraph',
			}
		);
		expect( ( listener.mock.calls[ 0 ][ 0 ] as CustomEvent ).detail ).toEqual( {
			value: 'Check the grammar and spelling of this text',
			autoSubmit: false,
			suggestionId: 'check-grammar',
		} );

		window.removeEventListener( 'big-sky-inline-suggestion-click', listener );
	} );

	it( 'keeps suggestion clicks working when the block editor store cannot be read', () => {
		mockBlockEditorStoreThrows = true;

		render( chat() );
		fireEvent.click( screen.getByText( 'Click suggestion' ) );

		expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith(
			'jetpack_big_sky_chat_suggestion_click',
			expect.objectContaining( { suggestion_id: 'simplify-text' } )
		);
	} );

	it( 'records the selected option and block context for a dropdown suggestion', () => {
		mockSelectedBlockType = 'core/paragraph';
		const listener = vi.fn();
		window.addEventListener( 'big-sky-inline-suggestion-click', listener );

		render(
			chat( {
				useSuggestions: () => ( {
					suggestions: [
						{
							id: 'change-tone',
							label: 'Change tone',
							prompt: '',
							options: [
								{
									id: 'formal',
									label: 'Formal',
									value: 'Change the tone of this text to be more formal',
								},
							],
						},
					],
					replaceEmptyViewSuggestions: true,
				} ),
			} )
		);
		vi.mocked( recordBigSkyTracksEvent ).mockClear();

		fireEvent.click( screen.getByText( 'Click block dropdown suggestion' ) );

		expect( recordBigSkyTracksEvent ).toHaveBeenCalledTimes( 1 );
		expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith(
			'jetpack_big_sky_chat_suggestion_click',
			{
				suggestion_text: 'Change the tone of this text to be more formal',
				suggestion_id: 'change-tone',
				available_suggestions: '|change-tone|',
				option_id: 'formal',
				block_type: 'core/paragraph',
			}
		);
		expect( ( listener.mock.calls[ 0 ][ 0 ] as CustomEvent ).detail ).toEqual( {
			value: 'Change the tone of this text to be more formal',
			autoSubmit: false,
			suggestionId: 'change-tone',
		} );

		window.removeEventListener( 'big-sky-inline-suggestion-click', listener );
	} );

	it( 'does not add block context to a post-level dropdown when a block is selected', () => {
		mockSelectedBlockType = 'core/paragraph';
		render( chat() );

		fireEvent.click( screen.getByText( 'Click post dropdown suggestion' ) );

		expect( recordBigSkyTracksEvent ).toHaveBeenCalledTimes( 1 );
		expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith(
			'jetpack_big_sky_chat_suggestion_click',
			{
				suggestion_text: 'Generate an SEO title for this post',
				suggestion_id: 'seo-enhancer',
				available_suggestions: '|seo-enhancer|',
				option_id: 'seo-title',
			}
		);
	} );

	it( 'records the option when the click carries no available suggestions', () => {
		// Agenttic's own container reports the footer list, which is empty while the
		// chips live in the empty view.
		const feedback = {
			id: 'get-feedback',
			label: 'Get feedback',
			prompt: '',
			options: [
				{ id: 'proofread-content', label: 'Proofread', value: 'Proofread this saved post' },
			],
		};

		render( chat( { emptyViewSuggestions: [ feedback ] } ) );
		vi.mocked( recordBigSkyTracksEvent ).mockClear();

		fireEvent.click( screen.getByText( 'Click feedback dropdown without context' ) );

		expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith(
			'jetpack_big_sky_chat_suggestion_click',
			{
				suggestion_text: 'Proofread this saved post',
				suggestion_id: 'get-feedback',
				available_suggestions: '|get-feedback|',
				option_id: 'proofread-content',
			}
		);
	} );

	it( 'passes the floating suggestion limit to external providers', () => {
		const useSuggestions = vi.fn( () => ( { suggestions: [] } ) );

		render( chat( { useSuggestions: useSuggestions } ) );

		expect( useSuggestions ).toHaveBeenCalledWith( 3 );
	} );

	it( 'does not limit external provider suggestions while docked', () => {
		const useSuggestions = vi.fn( () => ( { suggestions: [] } ) );

		render( chat( { isDocked: true, useSuggestions: useSuggestions } ) );

		expect( useSuggestions ).toHaveBeenCalledWith( undefined );
	} );

	it( 'uses the current Gutenberg block type when the selected block changes', () => {
		mockSelectedBlockType = 'core/paragraph';
		const useSuggestions = () => ( {
			suggestions: [
				{
					id: 'check-grammar',
					label: 'Check grammar',
					prompt: 'Check the grammar and spelling of this text',
				},
			],
			replaceEmptyViewSuggestions: true,
		} );
		const { rerender } = render( chat( { useSuggestions } ) );

		mockSelectedBlockType = 'core/heading';
		rerender( chat( { useSuggestions } ) );
		fireEvent.click( screen.getByText( 'Click block suggestion' ) );

		expect( recordBigSkyTracksEvent ).toHaveBeenLastCalledWith(
			'jetpack_big_sky_chat_suggestion_click',
			{
				suggestion_text: 'Check the grammar and spelling of this text',
				suggestion_id: 'check-grammar',
				available_suggestions: '|check-grammar|',
				block_type: 'core/heading',
			}
		);
	} );

	it( 'keeps showing the provider suggestions in the empty view after the store is cleared', () => {
		// Reproduces the regression where clicking a suggestion calls
		// clearSuggestions() (emptying the store) and the empty view then falls
		// back to the static defaults instead of the persistent provider list.
		const customSuggestions: Suggestion[] = [
			{ id: 'attention', label: 'What needs my attention today?', prompt: 'attention' },
		];
		const staticDefaults: Suggestion[] = [
			{ id: 'getting-started', label: 'Getting started with WordPress', prompt: 'getting-started' },
		];
		const useSuggestions = vi.fn( () => ( { suggestions: customSuggestions } ) );

		// Store is empty (as it is right after clearSuggestions()), no messages,
		// and the input is empty — the empty-view fallback branch.
		mockUseAgentChat.mockReturnValue( agentChatReturn() );
		mockUseImageUpload.mockReturnValue( createImageUpload() );
		mockIsReaderChatAgent.mockReturnValue( false );

		render( chat( { emptyViewSuggestions: staticDefaults, useSuggestions: useSuggestions } ) );

		expect( screen.getByText( 'What needs my attention today?' ) ).toBeTruthy();
		expect( screen.queryByText( 'Getting started with WordPress' ) ).toBeNull();
	} );

	it( 'combines provider empty-view suggestions with dynamic suggestions', () => {
		const emptySuggestions: Suggestion[] = [
			{ id: 'customize-colors', label: 'Customize colors', prompt: 'Customize colors' },
			{ id: 'change-page-layout', label: 'Change page layout', prompt: 'Change page layout' },
		];
		const dynamicSuggestions: Suggestion[] = [
			{ id: 'dynamic-action', label: 'Dynamic action', prompt: 'Run the dynamic action' },
		];
		const useSuggestions = vi.fn( () => ( { suggestions: dynamicSuggestions } ) );

		mockUseAgentChat.mockReturnValue( {
			addMessage: vi.fn(),
			messages: [],
			suggestions: dynamicSuggestions,
			isProcessing: false,
			error: null,
			loadMessages: vi.fn(),
			onSubmit: vi.fn(),
			abortCurrentRequest: vi.fn(),
			clearSuggestions: vi.fn(),
			registerSuggestions: vi.fn(),
			registerMessageActions: vi.fn(),
			progressMessage: null,
		} );

		render(
			<OrchestratorChat
				emptyViewSuggestions={ emptySuggestions }
				isDocked={ false }
				isOpen
				suggestionsVisible
				onClose={ vi.fn() }
				onExpand={ vi.fn() }
				chatHeaderOptions={ [] }
				markdownComponents={ {} }
				markdownExtensions={ {} }
				isCompactMode={ false }
				useSuggestions={ useSuggestions }
				onHasMessagesChange={ vi.fn() }
			/>
		);

		expect( screen.getByText( 'Customize colors' ) ).toBeTruthy();
		expect( screen.getByText( 'Change page layout' ) ).toBeTruthy();
		expect( screen.getByText( 'Dynamic action' ) ).toBeTruthy();
	} );

	it( 'replaces provider empty-view suggestions with contextual dynamic suggestions', () => {
		mockSelectedBlockType = 'core/paragraph';
		const emptySuggestions: Suggestion[] = [
			{ id: 'simple-review', label: 'Simple Review', prompt: 'Review this page' },
			{ id: 'proofread', label: 'Proofread', prompt: 'Proofread this page' },
		];
		const blockSuggestions: Suggestion[] = [
			{ id: 'change-tone', label: 'Change tone', prompt: 'Change the tone' },
			{ id: 'check-grammar', label: 'Check grammar', prompt: 'Check the grammar' },
		];
		const useSuggestions = vi.fn( () => ( {
			suggestions: blockSuggestions,
			replaceEmptyViewSuggestions: true,
		} ) );

		mockUseAgentChat.mockReturnValue( {
			addMessage: vi.fn(),
			messages: [],
			suggestions: blockSuggestions,
			isProcessing: false,
			error: null,
			loadMessages: vi.fn(),
			onSubmit: vi.fn(),
			abortCurrentRequest: vi.fn(),
			clearSuggestions: vi.fn(),
			registerSuggestions: vi.fn(),
			registerMessageActions: vi.fn(),
			progressMessage: null,
		} );

		render(
			<OrchestratorChat
				emptyViewSuggestions={ emptySuggestions }
				isDocked={ false }
				isOpen
				suggestionsVisible
				onClose={ vi.fn() }
				onExpand={ vi.fn() }
				chatHeaderOptions={ [] }
				markdownComponents={ {} }
				markdownExtensions={ {} }
				isCompactMode={ false }
				useSuggestions={ useSuggestions }
				onHasMessagesChange={ vi.fn() }
			/>
		);

		expect( screen.queryByText( 'Simple Review' ) ).toBeNull();
		expect( screen.queryByText( 'Proofread' ) ).toBeNull();
		expect( screen.getByText( 'Change tone' ) ).toBeTruthy();
		expect( screen.getByText( 'Check grammar' ) ).toBeTruthy();
		expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith(
			'jetpack_big_sky_chat_suggestions_rendered',
			{
				suggestions: '|change-tone|check-grammar|',
				block_type: 'core/paragraph',
			}
		);
	} );

	it( 'tracks the same contextual suggestions again when the selected block type changes', () => {
		mockSelectedBlockType = 'core/paragraph';
		const blockSuggestions: Suggestion[] = [
			{ id: 'change-tone', label: 'Change tone', prompt: 'Change the tone' },
			{ id: 'check-grammar', label: 'Check grammar', prompt: 'Check the grammar' },
		];
		const useSuggestions = vi.fn( () => ( {
			suggestions: blockSuggestions,
			replaceEmptyViewSuggestions: true,
		} ) );
		mockUseAgentChat.mockReturnValue( agentChatReturn( { suggestions: blockSuggestions } ) );

		const { rerender } = render( chat( { useSuggestions } ) );

		expect( recordBigSkyTracksEvent ).toHaveBeenLastCalledWith(
			'jetpack_big_sky_chat_suggestions_rendered',
			{
				suggestions: '|change-tone|check-grammar|',
				block_type: 'core/paragraph',
			}
		);
		rerender( chat( { useSuggestions } ) );
		expect( recordBigSkyTracksEvent ).toHaveBeenCalledTimes( 1 );

		mockSelectedBlockType = 'core/heading';
		rerender( chat( { useSuggestions } ) );

		expect( recordBigSkyTracksEvent ).toHaveBeenLastCalledWith(
			'jetpack_big_sky_chat_suggestions_rendered',
			{
				suggestions: '|change-tone|check-grammar|',
				block_type: 'core/heading',
			}
		);
		expect( recordBigSkyTracksEvent ).toHaveBeenCalledTimes( 2 );
	} );

	it.each( [
		{
			behavior: 'registers block chips again',
			replaceEmptyViewSuggestions: true,
			registrations: 2,
		},
		{
			behavior: 'leaves other chips cleared',
			replaceEmptyViewSuggestions: false,
			registrations: 1,
		},
	] )(
		'$behavior when another block is selected',
		( { replaceEmptyViewSuggestions, registrations } ) => {
			mockSelectedBlockClientId = 'paragraph-1';
			const suggestions: Suggestion[] = [
				{ id: 'change-tone', label: 'Change tone', prompt: 'Change the tone' },
			];
			const useSuggestions = vi.fn( () => ( { suggestions, replaceEmptyViewSuggestions } ) );
			const registerSuggestions = vi.fn();
			mockUseAgentChat.mockReturnValue( agentChatReturn( { registerSuggestions } ) );

			const { rerender } = render( chat( { useSuggestions } ) );
			rerender( chat( { useSuggestions } ) );

			expect( registerSuggestions ).toHaveBeenCalledTimes( 1 );

			// A click cleared the chips; the next paragraph offers the same ones.
			mockSelectedBlockClientId = 'paragraph-2';
			rerender( chat( { useSuggestions } ) );

			expect( registerSuggestions ).toHaveBeenCalledTimes( registrations );
			expect( registerSuggestions ).toHaveBeenLastCalledWith( suggestions );
		}
	);

	it( 'does not re-track lingering contextual suggestions when a block is deselected', () => {
		mockSelectedBlockType = 'core/paragraph';
		const blockSuggestions: Suggestion[] = [
			{ id: 'change-tone', label: 'Change tone', prompt: 'Change the tone' },
			{ id: 'check-grammar', label: 'Check grammar', prompt: 'Check the grammar' },
		];
		const useSuggestions = vi.fn( () => ( {
			suggestions: blockSuggestions,
			replaceEmptyViewSuggestions: true,
		} ) );
		mockUseAgentChat.mockReturnValue( agentChatReturn( { suggestions: blockSuggestions } ) );

		const { rerender } = render( chat( { useSuggestions } ) );

		expect( recordBigSkyTracksEvent ).toHaveBeenCalledTimes( 1 );
		mockSelectedBlockType = undefined;
		rerender( chat( { useSuggestions } ) );
		mockSelectedBlockType = 'core/paragraph';
		rerender( chat( { useSuggestions } ) );

		expect( recordBigSkyTracksEvent ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'falls back to the static empty-view suggestions when the provider has none', () => {
		const staticDefaults: Suggestion[] = [
			{ id: 'getting-started', label: 'Getting started with WordPress', prompt: 'getting-started' },
		];
		const useSuggestions = vi.fn( () => ( { suggestions: [] } ) );

		render( chat( { emptyViewSuggestions: staticDefaults, useSuggestions: useSuggestions } ) );

		expect( screen.getByText( 'Getting started with WordPress' ) ).toBeTruthy();
	} );

	it( 'keeps the empty-view suggestions while the user types', () => {
		const staticDefaults: Suggestion[] = [
			{ id: 'getting-started', label: 'Getting started with WordPress', prompt: 'getting-started' },
		];

		render( chat( { emptyViewSuggestions: staticDefaults } ) );
		fireEvent.click( screen.getByText( 'Type message' ) );

		expect( screen.getByText( 'Getting started with WordPress' ) ).toBeTruthy();
	} );

	it( 'does not add block context to non-contextual empty-view suggestions', () => {
		mockSelectedBlockType = 'core/paragraph';
		const staticDefaults: Suggestion[] = [
			{ id: 'getting-started', label: 'Getting started with WordPress', prompt: 'getting-started' },
		];

		render( chat( { emptyViewSuggestions: staticDefaults } ) );

		expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith(
			'jetpack_big_sky_chat_suggestions_rendered',
			{
				suggestions: '|getting-started|',
			}
		);
	} );

	it( 'tracks suggestions without block context when the block editor store is unavailable', () => {
		mockBlockEditorStoreThrows = true;
		const blockSuggestions: Suggestion[] = [
			{ id: 'check-grammar', label: 'Check grammar', prompt: 'Check the grammar' },
		];
		const useSuggestions = vi.fn( () => ( {
			suggestions: blockSuggestions,
			replaceEmptyViewSuggestions: true,
		} ) );
		mockUseAgentChat.mockReturnValue( agentChatReturn( { suggestions: blockSuggestions } ) );

		render( chat( { useSuggestions } ) );

		expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith(
			'jetpack_big_sky_chat_suggestions_rendered',
			{
				suggestions: '|check-grammar|',
			}
		);
	} );

	it( 'does not track chat_suggestions_rendered while the conversation is loading', () => {
		mockUseConversation.mockReturnValue( { isLoading: true } );
		const staticDefaults: Suggestion[] = [
			{ id: 'getting-started', label: 'Getting started with WordPress', prompt: 'getting-started' },
		];

		render( chat( { emptyViewSuggestions: staticDefaults } ) );

		expect( screen.queryByText( 'Getting started with WordPress' ) ).toBeNull();
		expect( recordBigSkyTracksEvent ).not.toHaveBeenCalledWith(
			'jetpack_big_sky_chat_suggestions_rendered',
			expect.anything()
		);
	} );

	it( 'does not track chat_suggestions_rendered while the chat is minimized', () => {
		const staticDefaults: Suggestion[] = [
			{ id: 'getting-started', label: 'Getting started with WordPress', prompt: 'getting-started' },
		];

		render(
			chat( { emptyViewSuggestions: staticDefaults, isOpen: false, suggestionsVisible: false } )
		);

		expect( screen.queryByText( 'Getting started with WordPress' ) ).toBeNull();
		expect( recordBigSkyTracksEvent ).not.toHaveBeenCalledWith(
			'jetpack_big_sky_chat_suggestions_rendered',
			expect.anything()
		);
	} );

	it( 'does not re-track cached suggestions when the block type changes while loading', () => {
		mockSelectedBlockType = 'core/paragraph';
		const blockSuggestions: Suggestion[] = [
			{ id: 'check-grammar', label: 'Check grammar', prompt: 'Check the grammar' },
		];
		const useSuggestions = vi.fn( () => ( {
			suggestions: blockSuggestions,
			replaceEmptyViewSuggestions: true,
		} ) );
		mockUseAgentChat.mockReturnValue( agentChatReturn( { suggestions: blockSuggestions } ) );

		const { rerender } = render( chat( { useSuggestions } ) );
		expect( recordBigSkyTracksEvent ).toHaveBeenCalledTimes( 1 );

		mockUseConversation.mockReturnValue( { isLoading: true } );
		mockSelectedBlockType = 'core/heading';
		rerender( chat( { useSuggestions } ) );

		expect( recordBigSkyTracksEvent ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'tracks the suggestions Agenttic reports as rendered rather than the full list', () => {
		// Floating mode: Agenttic renders the first three chips only.
		mockRenderedSuggestionsLimit = 3;
		const staticDefaults: Suggestion[] = [ 'one', 'two', 'three', 'four', 'five' ].map(
			( id ) => ( { id, label: id, prompt: id } )
		);

		render( chat( { emptyViewSuggestions: staticDefaults } ) );

		expect( recordBigSkyTracksEvent ).toHaveBeenCalledTimes( 1 );
		expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith(
			'jetpack_big_sky_chat_suggestions_rendered',
			{ suggestions: '|one|two|three|' }
		);
	} );

	it( 'reports the rendered set as the available suggestions for clicks without context', () => {
		mockRenderedSuggestionsLimit = 1;
		const feedback: Suggestion = {
			id: 'get-feedback',
			label: 'Get feedback',
			prompt: '',
			options: [
				{ id: 'proofread-content', label: 'Proofread', value: 'Proofread this saved post' },
			],
		};
		const truncated: Suggestion = { id: 'seo-enhancer', label: 'SEO Enhancer', prompt: 'SEO' };

		render( chat( { emptyViewSuggestions: [ feedback, truncated ] } ) );
		vi.mocked( recordBigSkyTracksEvent ).mockClear();

		fireEvent.click( screen.getByText( 'Click feedback dropdown without context' ) );

		expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith(
			'jetpack_big_sky_chat_suggestion_click',
			expect.objectContaining( { available_suggestions: '|get-feedback|' } )
		);
	} );

	it( 'records the rendered subset when an empty-view click hands over the full list', () => {
		mockRenderedSuggestionsLimit = 1;
		const shown: Suggestion = {
			id: 'getting-started',
			label: 'Getting started',
			prompt: 'getting-started',
		};
		const truncated: Suggestion = { id: 'seo-enhancer', label: 'SEO Enhancer', prompt: 'SEO' };

		render( chat( { emptyViewSuggestions: [ shown, truncated ] } ) );
		vi.mocked( recordBigSkyTracksEvent ).mockClear();

		// The mock's empty view passes its whole list, like GroupedEmptyView does.
		fireEvent.click( screen.getByText( 'Getting started' ) );

		expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith(
			'jetpack_big_sky_chat_suggestion_click',
			expect.objectContaining( {
				suggestion_id: 'getting-started',
				available_suggestions: '|getting-started|',
			} )
		);
	} );

	it( 'sends the message directly when no images are pending', async () => {
		const { onSubmit } = mockUseAgentChat();

		render( chat() );

		fireEvent.click( screen.getByText( 'Submit message' ) );

		await waitFor( () => {
			expect( onSubmit ).toHaveBeenCalledWith( 'Describe these images' );
		} );
	} );

	it( 'answers /credits in the thread without sending it to the model', () => {
		const { onSubmit, addMessage, clearError } = mockUseAgentChat();
		mockCreditsCommand = {
			state: 'balance',
			answer: { status: { plan: 'paid', remaining: 5, percent: 1, pools: [] } },
		};

		render( chat() );
		fireEvent.click( screen.getByText( 'Submit credits command' ) );

		expect( onSubmit ).not.toHaveBeenCalled();
		expect( clearError ).toHaveBeenCalled();
		expect( addMessage ).toHaveBeenCalledWith(
			expect.objectContaining( { id: expect.stringMatching( /^credits-command-/ ), role: 'agent' } )
		);
		expect( addMessage ).toHaveBeenCalledWith(
			expect.objectContaining( { role: 'user', content: [ { type: 'text', text: '/credits' } ] } )
		);
		expect( recordBigSkyTracksEvent ).not.toHaveBeenCalledWith(
			'jetpack_big_sky_chat_input_send_message',
			expect.anything()
		);
	} );

	it( 'answers /credits when the credits popover asks for it', () => {
		const { onSubmit, addMessage } = mockUseAgentChat();
		mockCreditsCommand = {
			state: 'balance',
			answer: { status: { plan: 'paid', remaining: 5, percent: 1, pools: [] } },
		};

		render( chat() );
		act( () => {
			mockCreditsOnShowCredits!();
		} );

		expect( onSubmit ).not.toHaveBeenCalled();
		expect( addMessage ).toHaveBeenCalledWith(
			expect.objectContaining( { role: 'user', content: [ { type: 'text', text: '/credits' } ] } )
		);
		expect( addMessage ).toHaveBeenCalledWith(
			expect.objectContaining( { id: expect.stringMatching( /^credits-command-/ ), role: 'agent' } )
		);
	} );

	it.each( [
		[ 'expands a compact chat first', { isOpen: false, isCompactMode: true }, 1 ],
		[ 'leaves an open chat as it is', { isOpen: true }, 0 ],
	] as const )( 'asking for /credits from the popover %s', ( _name, options, expands ) => {
		const onExpand = vi.fn();
		mockCreditsCommand = {
			state: 'balance',
			answer: { status: { plan: 'paid', remaining: 5, percent: 1, pools: [] } },
		};

		render( chat( { ...options, onExpand } ) );
		act( () => {
			mockCreditsOnShowCredits!();
		} );

		expect( onExpand ).toHaveBeenCalledTimes( expands );
	} );

	it( 'offers no credits popover button in the Reader chat', () => {
		mockIsReaderChatAgent.mockReturnValue( true );
		render( chat() );
		expect( mockCreditsOnShowCredits ).toBeUndefined();
	} );

	it( 'clears an earlier upload error when /credits answers', async () => {
		mockCreditsCommand = {
			state: 'balance',
			answer: { status: { plan: 'paid', remaining: 5, percent: 1, pools: [] } },
		};
		renderWithImageUpload(
			createImageUpload( {
				pendingImages: [ { id: 'p1' } ],
				uploadImagesToWordPress: vi.fn().mockRejectedValue( new Error( 'network' ) ),
			} )
		);
		fireEvent.click( screen.getByText( 'Submit message' ) );
		expect( await screen.findByTestId( 'chat-error' ) ).toHaveTextContent(
			'Failed to upload images. Please try again.'
		);

		fireEvent.click( screen.getByText( 'Submit credits command' ) );

		await waitFor( () => expect( screen.queryByTestId( 'chat-error' ) ).not.toBeInTheDocument() );
	} );

	it( 'sends /credits as any other message when no site balance is known', async () => {
		const { onSubmit, addMessage } = mockUseAgentChat();

		render( chat() );
		fireEvent.click( screen.getByText( 'Submit credits command' ) );

		await waitFor( () => {
			expect( onSubmit ).toHaveBeenCalledWith( ' /credits ' );
		} );
		expect( addMessage ).not.toHaveBeenCalled();
	} );

	it( 'labels a send from the composer', () => {
		render( chat() );

		fireEvent.click( screen.getByText( 'Submit message' ) );

		expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith(
			'jetpack_big_sky_chat_input_send_message',
			expect.objectContaining( { source: 'composer' } )
		);
	} );

	it( 'labels a send whose text is a suggestion on screen', () => {
		render( chat( { emptyViewSuggestions: [ { id: 's1', label: 'Describe these images' } ] } ) );

		fireEvent.click( screen.getByText( 'Submit message' ) );

		expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith(
			'jetpack_big_sky_chat_input_send_message',
			expect.objectContaining( { source: 'suggestion' } )
		);
	} );

	it( 'labels a send a host submits through the actions bridge', async () => {
		render( chat() );

		const submitChatMessage = mockRegisteredActions.submitChatMessage as (
			message: string
		) => Promise< void >;
		await act( async () => {
			await submitChatMessage( 'From the host' );
		} );

		expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith(
			'jetpack_big_sky_chat_input_send_message',
			expect.objectContaining( { source: 'host' } )
		);
	} );

	it( 'does not label a context-card submit as host', async () => {
		render( chat() );

		fireEvent.click( screen.getByText( 'Submit context card' ) );

		await waitFor( () => {
			expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith(
				'jetpack_big_sky_chat_input_send_message',
				expect.objectContaining( { source: 'composer' } )
			);
		} );
	} );

	it( 'gates a context-card submit on credits and keeps the card for a retry', async () => {
		mockCreditsBeforeSubmit.mockReturnValueOnce( false );
		render( chat() );

		fireEvent.click( screen.getByText( 'Submit context card' ) );

		await act( async () => {} );
		expect( mockCreditsBeforeSubmit ).toHaveBeenCalled();
		const { removeExternalContextCard } = vi.mocked( externalContext, true );
		expect( removeExternalContextCard ).not.toHaveBeenCalled();
		expect( recordBigSkyTracksEvent ).not.toHaveBeenCalledWith(
			'jetpack_big_sky_chat_input_send_message',
			expect.anything()
		);
	} );

	it( 'gates a host submit through the actions bridge on credits', async () => {
		mockCreditsBeforeSubmit.mockReturnValueOnce( false );
		render( chat() );

		const submitChatMessage = mockRegisteredActions.submitChatMessage as (
			message: string
		) => Promise< void >;
		await act( async () => {
			await submitChatMessage( 'From the host' );
		} );

		expect( recordBigSkyTracksEvent ).not.toHaveBeenCalledWith(
			'jetpack_big_sky_chat_input_send_message',
			expect.anything()
		);

		// The blocked host send must not leave its origin pending for the
		// composer send that follows.
		fireEvent.click( screen.getByText( 'Submit message' ) );

		expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith(
			'jetpack_big_sky_chat_input_send_message',
			expect.objectContaining( { source: 'composer' } )
		);
	} );

	it( 'gates a regeneration on credits', async () => {
		const agentticRegenerate = vi.fn();
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { getRegenerateHandler: vi.fn( () => agentticRegenerate ) } )
		);
		mockCreditsBeforeSubmit.mockReturnValueOnce( false );
		render( chat() );

		const regenerateConfig = mockUseRegenerateAction.mock.calls.at( -1 )![ 0 ] as {
			getRegenerateHandler?: ( message: unknown ) => ( () => Promise< void > ) | null | undefined;
		};
		await act( async () => {
			await regenerateConfig.getRegenerateHandler?.( { id: 'agent-1' } )?.();
		} );

		expect( mockCreditsBeforeSubmit ).toHaveBeenCalled();
		expect( agentticRegenerate ).not.toHaveBeenCalled();
		expect( recordAgentsManagerTracksEvent ).not.toHaveBeenCalledWith(
			'calypso_agents_manager_response_action_regenerate',
			expect.anything()
		);
	} );

	it( 'records a regeneration when credits allow it', async () => {
		const agentticRegenerate = vi.fn();
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { getRegenerateHandler: vi.fn( () => agentticRegenerate ) } )
		);
		mockCreditsBeforeSubmit.mockReturnValueOnce( true );
		render( chat() );

		const regenerateConfig = mockUseRegenerateAction.mock.calls.at( -1 )![ 0 ] as {
			getRegenerateHandler?: ( message: unknown ) => ( () => Promise< void > ) | null | undefined;
		};
		await act( async () => {
			await regenerateConfig.getRegenerateHandler?.( { id: 'agent-1' } )?.();
		} );

		expect( agentticRegenerate ).toHaveBeenCalledTimes( 1 );
		expect( recordAgentsManagerTracksEvent ).toHaveBeenCalledWith(
			'calypso_agents_manager_response_action_regenerate',
			{ message_id: 'agent-1' }
		);
	} );

	it( 'does not label a typed send that matches a suggestion that is not on screen', () => {
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( {
				suggestions: [
					{ id: 's1', label: 'Describe these images', prompt: 'Describe these images' },
				],
			} )
		);

		render( chat( { suggestionsVisible: false } ) );

		fireEvent.click( screen.getByText( 'Submit message' ) );

		expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith(
			'jetpack_big_sky_chat_input_send_message',
			expect.objectContaining( { source: 'composer' } )
		);
	} );

	it( 'fires `file_upload_success` after images upload on send, with the uploaded media count', async () => {
		const uploadImagesToWordPress = vi.fn().mockResolvedValue( [
			{ id: 1, url: 'a' },
			{ id: 2, url: 'b' },
		] );

		renderWithImageUpload(
			createImageUpload( {
				pendingImages: [ { id: 'p1' }, { id: 'p2' } ],
				uploadImagesToWordPress,
			} )
		);

		fireEvent.click( screen.getByText( 'Submit message' ) );

		await waitFor( () => {
			expect( uploadImagesToWordPress ).toHaveBeenCalled();
			expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith(
				'jetpack_big_sky_file_upload_success',
				{
					count: 2,
				}
			);
		} );
	} );

	it( 'keeps the message in the input while uploading and clears it on dispatch', async () => {
		let resolveUpload!: ( media: Array< { id: number; url: string } > ) => void;
		const uploadImagesToWordPress = vi.fn(
			() =>
				new Promise( ( resolve ) => {
					resolveUpload = resolve;
				} )
		);
		const { onSubmit } = mockUseAgentChat();

		renderWithImageUpload(
			createImageUpload( {
				pendingImages: [ { id: 'p1' } ],
				uploadImagesToWordPress,
			} )
		);

		fireEvent.click( screen.getByText( 'Type message' ) );
		fireEvent.click( screen.getByText( 'Submit message' ) );

		await waitFor( () => {
			expect( screen.getByTestId( 'input-value' ) ).toHaveTextContent( 'Describe these images' );
		} );

		await act( async () => {
			resolveUpload( [ { id: 1, url: 'a' } ] );
		} );

		expect( screen.getByTestId( 'input-value' ) ).toBeEmptyDOMElement();
		expect( onSubmit ).toHaveBeenCalledWith(
			'Describe these images',
			expect.objectContaining( { imageUrls: expect.any( Array ) } )
		);
	} );

	it( 'tracks `file_upload_cancel` and skips dispatch when the upload is aborted', async () => {
		const abortError = new Error( 'Image upload aborted' );
		abortError.name = 'AbortError';
		const { onSubmit } = mockUseAgentChat();

		renderWithImageUpload(
			createImageUpload( {
				pendingImages: [ { id: 'p1' } ],
				uploadImagesToWordPress: vi.fn().mockRejectedValue( abortError ),
			} )
		);

		fireEvent.click( screen.getByText( 'Submit message' ) );

		await waitFor( () => {
			expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith(
				'jetpack_big_sky_file_upload_cancel',
				{
					count: 1,
				}
			);
		} );
		expect( onSubmit ).not.toHaveBeenCalled();
	} );

	it( 'surfaces an upload error and skips dispatch when the upload fails', async () => {
		const { onSubmit } = mockUseAgentChat();

		renderWithImageUpload(
			createImageUpload( {
				pendingImages: [ { id: 'p1' } ],
				uploadImagesToWordPress: vi.fn().mockRejectedValue( new Error( 'network' ) ),
			} )
		);

		fireEvent.click( screen.getByText( 'Submit message' ) );

		await waitFor( () => {
			expect( screen.getByTestId( 'chat-error' ) ).toHaveTextContent(
				'Failed to upload images. Please try again.'
			);
		} );
		expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith( 'jetpack_big_sky_file_upload_error', {
			count: 1,
		} );
		expect( onSubmit ).not.toHaveBeenCalled();
	} );

	it( 'restores the message when dispatch fails after a successful upload', async () => {
		const uploadImagesToWordPress = vi.fn().mockResolvedValue( [ { id: 1, url: 'a' } ] );
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( {
				onSubmit: vi.fn().mockRejectedValue( new Error( 'dispatch failed' ) ),
			} )
		);

		renderWithImageUpload(
			createImageUpload( {
				pendingImages: [ { id: 'p1' } ],
				uploadImagesToWordPress,
			} )
		);

		fireEvent.click( screen.getByText( 'Type message' ) );
		fireEvent.click( screen.getByText( 'Submit message' ) );

		await waitFor( () => {
			expect( mockUseAgentChat().onSubmit ).toHaveBeenCalled();
		} );
		await waitFor( () => {
			expect( screen.getByTestId( 'input-value' ) ).toHaveTextContent( 'Describe these images' );
		} );
	} );

	it( 'restores the message when a text-only dispatch fails', async () => {
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( {
				onSubmit: vi.fn().mockRejectedValue( new Error( 'dispatch failed' ) ),
			} )
		);

		render( chat() );

		fireEvent.click( screen.getByText( 'Type message' ) );
		fireEvent.click( screen.getByText( 'Submit message' ) );

		await waitFor( () => {
			expect( mockUseAgentChat().onSubmit ).toHaveBeenCalled();
		} );
		await waitFor( () => {
			expect( screen.getByTestId( 'input-value' ) ).toHaveTextContent( 'Describe these images' );
		} );
	} );

	it( 'stops the upload instead of the agent request while images are uploading', () => {
		const abortUpload = vi.fn( () => true );
		const { abortCurrentRequest } = mockUseAgentChat();

		renderWithImageUpload(
			createImageUpload( {
				uploadingImages: [ { id: 'p1' } ],
				isUploadingImages: true,
				abortUpload,
			} )
		);

		fireEvent.click( screen.getByText( 'Stop' ) );

		expect( abortUpload ).toHaveBeenCalled();
		expect( abortCurrentRequest ).not.toHaveBeenCalled();
		expect( recordAgentsManagerTracksEvent ).toHaveBeenCalledWith(
			'calypso_agents_manager_chat_response_stopped',
			{ stopped_during: 'upload' }
		);
	} );

	it( 'stops the agent request when no upload is in flight', () => {
		const { abortCurrentRequest } = mockUseAgentChat();

		renderWithImageUpload( createImageUpload() );

		fireEvent.click( screen.getByText( 'Stop' ) );

		expect( abortCurrentRequest ).toHaveBeenCalled();
		expect( recordAgentsManagerTracksEvent ).toHaveBeenCalledWith(
			'calypso_agents_manager_chat_response_stopped',
			{ stopped_during: 'response' }
		);
	} );

	describe( 'interactive UI', () => {
		const formMessage = {
			id: 'form-message',
			role: 'agent',
			content: [
				{
					type: 'data',
					data: {
						a2ui: {
							data: [
								{
									version: 'v1.0',
									createSurface: {
										surfaceId: 'form',
										catalogId: BASIC_CATALOG_ID,
										sendDataModel: true,
									},
								},
								{
									version: 'v1.0',
									updateDataModel: { surfaceId: 'form', path: '/', value: { name: 'Ada' } },
								},
								{
									version: 'v1.0',
									updateComponents: {
										surfaceId: 'form',
										components: [ { id: 'root', component: 'Text', text: 'Form' } ],
									},
								},
							],
							metadata: { mimeType: 'application/a2ui+json' },
						},
					},
				},
			],
			timestamp: 1,
		};

		const formDataModel = { version: 'v1.0', surfaces: { form: { name: 'Ada' } } };
		const prompt = { ...userMessage, id: 'user-2', timestamp: 2 };

		// The form arrives in a reply, so it isn't restored from history.
		async function renderLiveForm() {
			const { rerender } = render( chat() );

			mockUseAgentChat.mockReturnValue( agentChatReturn( { isProcessing: true } ) );
			rerender( chat() );

			mockUseAgentChat.mockReturnValue(
				agentChatReturn( { messages: [ userMessage, formMessage ] } )
			);
			rerender( chat() );

			await waitFor( () => expect( getShownInteractiveUiDataModel() ).toEqual( formDataModel ) );

			return rerender;
		}

		async function dispatchFormAction( messageId = 'form-message', surfaceId = 'form' ) {
			const messages = mockAgentChat.mock.calls.at( -1 )![ 0 ].messages as Array< {
				id: string;
				content: Array< { componentProps?: { presentation?: InteractiveUiPresentation } } >;
			} >;

			const runtime = messages
				.find( ( message ) => message.id === messageId )!
				.content.find( ( content ) => content.componentProps?.presentation )!.componentProps!
				.presentation!.runtime!;

			await act( async () => {
				await runtime
					.getSurface( surfaceId )!
					.dispatchAction( { event: { name: 'submit' } }, 'root' );
			} );
		}

		const actionEventCalls = () =>
			vi
				.mocked( recordAgentsManagerTracksEvent )
				.mock.calls.filter(
					( [ eventName ] ) => eventName === 'calypso_agents_manager_interactive_ui_action'
				);

		it( 'doesn’t record an action the credits gate blocks', async () => {
			await renderLiveForm();
			mockCreditsBeforeSubmit.mockReturnValueOnce( false );

			await dispatchFormAction();

			expect( mockCreditsBeforeSubmit ).toHaveBeenCalled();
			expect( actionEventCalls() ).toEqual( [] );
			expect( mockUseAgentChat.mock.results.at( -1 )!.value.onSubmit ).not.toHaveBeenCalled();
		} );

		it( 'doesn’t send an action from a surface the user replied past', async () => {
			const rerender = await renderLiveForm();

			mockUseAgentChat.mockReturnValue(
				agentChatReturn( { messages: [ userMessage, formMessage, prompt ] } )
			);
			rerender( chat() );

			await dispatchFormAction();

			expect( actionEventCalls() ).toEqual( [] );
			expect( mockUseAgentChat.mock.results.at( -1 )!.value.onSubmit ).not.toHaveBeenCalled();
		} );

		it( 'records an action once, before sending it', async () => {
			await renderLiveForm();

			await dispatchFormAction();

			const onSubmit = vi.mocked( mockUseAgentChat.mock.results.at( -1 )!.value.onSubmit );

			const recordedCall = vi
				.mocked( recordAgentsManagerTracksEvent )
				.mock.calls.findIndex(
					( [ eventName ] ) => eventName === 'calypso_agents_manager_interactive_ui_action'
				);

			expect( actionEventCalls() ).toHaveLength( 1 );
			expect( onSubmit ).toHaveBeenCalledWith(
				expect.stringContaining( '"action"' ),
				expect.objectContaining( { type: 'context' } )
			);
			expect(
				vi.mocked( recordAgentsManagerTracksEvent ).mock.invocationCallOrder[ recordedCall ]
			).toBeLessThan( onSubmit.mock.invocationCallOrder[ 0 ] );
		} );

		it( 'records a live surface once it renders', async () => {
			await renderLiveForm();

			expect( recordAgentsManagerTracksEvent ).toHaveBeenCalledWith(
				'calypso_agents_manager_interactive_ui_rendered',
				{ surface_id: 'form', catalog_id: BASIC_CATALOG_ID, component_type: 'Text' }
			);
		} );

		describe( 'once Agenttic gives the prompt a new ID', () => {
			const newFormMessage = {
				...JSON.parse(
					JSON.stringify( formMessage ).replaceAll( '"form"', '"new-form"' ).replace( 'Ada', '' )
				),
				id: 'new-form-message',
			};

			const newFormDataModel = { version: 'v1.0', surfaces: { 'new-form': { name: '' } } };

			// A reply that ends without a streamed message is rebuilt from Agenttic's history, which
			// gives each user message a new ID.
			const rebuiltMessages = [
				{ ...userMessage, id: 'history-1' },
				formMessage,
				{ ...prompt, id: 'history-2' },
				newFormMessage,
			];

			async function renderRebuiltReply() {
				const rerender = await renderLiveForm();

				mockUseAgentChat.mockReturnValue(
					agentChatReturn( { messages: [ userMessage, formMessage, prompt ], isProcessing: true } )
				);
				rerender( chat() );

				mockUseAgentChat.mockReturnValue( agentChatReturn( { messages: rebuiltMessages } ) );
				rerender( chat() );

				await waitFor( () =>
					expect( getShownInteractiveUiDataModel() ).toEqual( newFormDataModel )
				);

				return rerender;
			}

			it( 'sends only the newer form’s data with its action', async () => {
				const rerender = await renderRebuiltReply();

				const actionMessage = {
					id: 'user-3',
					role: 'user',
					content: [ { type: 'context', text: '{"version":"v1.0","action":{}}' } ],
					timestamp: 3,
				};

				await dispatchFormAction( 'new-form-message', 'new-form' );

				mockUseAgentChat.mockReturnValue(
					agentChatReturn( { messages: [ ...rebuiltMessages, actionMessage ], isProcessing: true } )
				);
				rerender( chat() );

				expect( getShownInteractiveUiDataModel() ).toEqual( newFormDataModel );
			} );

			it( 'sends only the newer form’s data with the next prompt', async () => {
				const rerender = await renderRebuiltReply();

				mockUseAgentChat.mockReturnValue(
					agentChatReturn( {
						messages: [ ...rebuiltMessages, { ...userMessage, id: 'user-3', timestamp: 3 } ],
						isProcessing: true,
					} )
				);
				rerender( chat() );

				expect( getShownInteractiveUiDataModel() ).toEqual( newFormDataModel );
			} );
		} );

		it( 'sends the data a regenerated prompt first sent', async () => {
			const rerender = await renderLiveForm();

			mockUseAgentChat.mockReturnValue(
				agentChatReturn( { messages: [ userMessage, formMessage, prompt ], isProcessing: true } )
			);
			rerender( chat() );

			mockUseAgentChat.mockReturnValue(
				agentChatReturn( {
					messages: [
						userMessage,
						formMessage,
						prompt,
						showComponentMessage( 'agent-2', 'Saved.' ),
					],
				} )
			);
			rerender( chat() );

			// Regenerating the reply re-sends the prompt as a new message.
			mockUseAgentChat.mockReturnValue(
				agentChatReturn( {
					messages: [ userMessage, formMessage, { ...prompt, id: 'user-2-regenerated' } ],
					isProcessing: true,
				} )
			);
			rerender( chat() );

			expect( getShownInteractiveUiDataModel() ).toEqual( formDataModel );
		} );

		it( 'doesn’t send a form an unanswered prompt replied past while images upload', async () => {
			const rerender = await renderLiveForm();

			// The prompt is stopped before its reply starts.
			mockUseAgentChat.mockReturnValue(
				agentChatReturn( { messages: [ userMessage, formMessage, prompt ], isProcessing: true } )
			);
			rerender( chat() );

			mockUseAgentChat.mockReturnValue(
				agentChatReturn( { messages: [ userMessage, formMessage, prompt ] } )
			);
			rerender( chat() );

			mockUseImageUpload.mockReturnValue( createImageUpload( { isUploadingImages: true } ) );
			rerender( chat() );

			expect( getShownInteractiveUiDataModel() ).toBeUndefined();
		} );

		it( 'doesn’t send the data of a form in a reply being regenerated', async () => {
			const rerender = await renderLiveForm();

			// Regenerating the form's reply re-sends the prompt without it.
			mockUseAgentChat.mockReturnValue(
				agentChatReturn( {
					messages: [ { ...userMessage, id: 'user-regenerated' } ],
					isProcessing: true,
				} )
			);
			rerender( chat() );

			expect( getShownInteractiveUiDataModel() ).toBeUndefined();
		} );
	} );

	describe( 'chat error tracking', () => {
		const chatErrorCalls = () =>
			vi
				.mocked( recordAgentsManagerTracksEvent )
				.mock.calls.filter(
					( [ eventName ] ) => eventName === 'calypso_agents_manager_chat_error'
				);

		it( 'records one event per error shown, with its type', () => {
			mockUseAgentChat.mockReturnValue(
				agentChatReturn( { error: 'ai_editorial_review_over_limit' } )
			);

			const { rerender } = render( chat() );
			rerender( chat() );

			expect( chatErrorCalls() ).toEqual( [
				[ 'calypso_agents_manager_chat_error', { error_type: 'usage_limit' } ],
			] );
		} );

		it( 'records the same error again once the chat has recovered from it', () => {
			mockUseAgentChat.mockReturnValue( agentChatReturn( { error: 'Some other error.' } ) );
			const { rerender } = render( chat() );

			mockUseAgentChat.mockReturnValue( agentChatReturn( { error: null } ) );
			rerender( chat() );

			mockUseAgentChat.mockReturnValue( agentChatReturn( { error: 'Some other error.' } ) );
			rerender( chat() );

			expect( chatErrorCalls() ).toEqual( [
				[ 'calypso_agents_manager_chat_error', { error_type: 'other' } ],
				[ 'calypso_agents_manager_chat_error', { error_type: 'other' } ],
			] );
		} );

		it( 'records nothing while there is no error', () => {
			render( chat() );

			expect( chatErrorCalls() ).toEqual( [] );
		} );

		it( 'labels a credits refusal by its code, and reads the code once per error', () => {
			mockTakeRefusalCode.mockReturnValueOnce( 'ai_credit_allowance_exhausted' );
			mockUseAgentChat.mockReturnValue(
				agentChatReturn( { error: 'Streaming error: You’ve used all your site credits.' } )
			);
			const { rerender } = render( chat() );
			rerender( chat() );

			mockUseAgentChat.mockReturnValue( agentChatReturn( { error: null } ) );
			rerender( chat() );
			mockUseAgentChat.mockReturnValue( agentChatReturn( { error: 'Some other error.' } ) );
			rerender( chat() );

			expect( mockTakeRefusalCode ).toHaveBeenCalledTimes( 2 );
			expect( chatErrorCalls() ).toEqual( [
				[ 'calypso_agents_manager_chat_error', { error_type: 'credits' } ],
				[ 'calypso_agents_manager_chat_error', { error_type: 'other' } ],
			] );
		} );
	} );

	describe( 'credits refusal notice', () => {
		const refusalError =
			'Streaming error: This site has used all of its AI credits, including top-ups.';
		const outNotice = { message: 'You’ve used all your site credits.', dismissible: false };
		const refusalNotice = {
			message: 'You’ve used all your site credits.',
			action: { label: 'Add credits', href: 'https://example.com/checkout' },
			dismissible: false,
		};
		const chatProps = () =>
			mockAgentChat.mock.calls.at( -1 )![ 0 ] as {
				error?: string | null;
				errorNotice?: unknown;
				notice?: unknown;
			};

		beforeEach( () => {
			mockCreditsNotice.mockReturnValue( outNotice );
			mockRefusalNotice.mockReturnValue( refusalNotice );
		} );

		it( 'shows the refusal notice in place of the error, beside the composer’s notice', () => {
			mockUseAgentChat.mockReturnValue( agentChatReturn( { error: refusalError } ) );
			render( chat() );

			expect( chatProps().error ).toBeNull();
			expect( chatProps().errorNotice ).toBe( refusalNotice );
			expect( chatProps().notice ).toBe( outNotice );
		} );

		it( 'keeps the error text and the composer’s notice without a refusal notice', () => {
			mockRefusalNotice.mockReturnValue( undefined );
			mockUseAgentChat.mockReturnValue( agentChatReturn( { error: refusalError } ) );
			render( chat() );

			expect( chatProps().error ).toBe( refusalError );
			expect( chatProps().errorNotice ).toBeUndefined();
			expect( chatProps().notice ).toBe( outNotice );
		} );

		it( 'restores the composer’s notice once the error clears', () => {
			mockUseAgentChat.mockReturnValue( agentChatReturn( { error: refusalError } ) );
			const { rerender } = render( chat() );
			mockUseAgentChat.mockReturnValue( agentChatReturn( { error: null } ) );
			rerender( chat() );

			expect( chatProps().error ).toBeNull();
			expect( chatProps().errorNotice ).toBeUndefined();
			expect( chatProps().notice ).toBe( outNotice );
		} );

		it( 'shows neither the error nor its notice while a failed resume hides the error', () => {
			mockUseConversation.mockReturnValue( { isLoading: false, hasFailedResume: true } );
			mockUseAgentChat.mockReturnValue( agentChatReturn( { error: refusalError } ) );
			render( chat() );

			expect( chatProps().error ).toBeNull();
			expect( chatProps().errorNotice ).toBeUndefined();
			expect( chatProps().notice ).toBe( outNotice );
		} );

		it( 'still shows an upload error beside the refusal notice', async () => {
			mockUseAgentChat.mockReturnValue( agentChatReturn( { error: refusalError } ) );
			renderWithImageUpload(
				createImageUpload( {
					pendingImages: [ { id: 'p1' } ],
					uploadImagesToWordPress: vi.fn().mockRejectedValue( new Error( 'network' ) ),
				} )
			);

			fireEvent.click( screen.getByText( 'Submit message' ) );

			await waitFor( () =>
				expect( chatProps().error ).toBe( 'Failed to upload images. Please try again.' )
			);
			expect( chatProps().errorNotice ).toBe( refusalNotice );
		} );
	} );

	describe( 'response outcome tracking', () => {
		const outcomeCalls = () =>
			vi
				.mocked( recordAgentsManagerTracksEvent )
				.mock.calls.filter(
					( [ eventName ] ) => eventName === 'calypso_agents_manager_chat_response_completed'
				);

		beforeEach( () => {
			vi.mocked( recordAgentsManagerTracksEvent ).mockClear();
		} );

		it( 'records one completed outcome per task, with the reply message id', async () => {
			render( chat() );

			await act( async () => {
				await mockAgentChatConfig?.onTaskUpdate?.(
					createCompletedCheckpointUpdate( 'task-outcome', 'agent-outcome' )
				);
				await mockAgentChatConfig?.onTaskUpdate?.(
					createCompletedCheckpointUpdate( 'task-outcome', 'agent-outcome' )
				);
			} );

			expect( outcomeCalls() ).toEqual( [
				[
					'calypso_agents_manager_chat_response_completed',
					{ status: 'completed', message_id: 'agent-outcome' },
				],
			] );
		} );

		it.each( [ 'failed', 'canceled' ] as const )( 'records a %s outcome', async ( state ) => {
			render( chat() );

			await act( async () => {
				await mockAgentChatConfig?.onTaskUpdate?.( {
					id: `task-${ state }`,
					status: { state },
					final: true,
					kind: 'status',
				} as TaskUpdate );
			} );

			expect( outcomeCalls() ).toEqual( [
				[ 'calypso_agents_manager_chat_response_completed', { status: state } ],
			] );
		} );

		it( 'records nothing while the task is still working', async () => {
			render( chat() );

			await act( async () => {
				await mockAgentChatConfig?.onTaskUpdate?.( {
					id: 'task-working',
					status: { state: 'working' },
					final: false,
					kind: 'status',
				} as TaskUpdate );
			} );

			expect( outcomeCalls() ).toEqual( [] );
		} );
	} );

	it( 'drops a same-tick duplicate send before upload state propagates', async () => {
		const uploadImagesToWordPress = vi.fn(
			() => new Promise( () => {} ) // stays pending
		);

		renderWithImageUpload(
			createImageUpload( {
				pendingImages: [ { id: 'p1' } ],
				uploadImagesToWordPress,
			} )
		);

		fireEvent.click( screen.getByText( 'Submit message' ) );
		fireEvent.click( screen.getByText( 'Submit message' ) );

		await waitFor( () => {
			expect( uploadImagesToWordPress ).toHaveBeenCalledTimes( 1 );
		} );
		expect( recordBigSkyTracksEvent ).not.toHaveBeenCalledWith(
			'jetpack_big_sky_file_upload_error',
			expect.anything()
		);
	} );

	it( 'drops sends while an upload is in flight', () => {
		const uploadImagesToWordPress = vi.fn();

		renderWithImageUpload(
			createImageUpload( {
				uploadingImages: [ { id: 'p1' } ],
				isUploadingImages: true,
				uploadImagesToWordPress,
			} )
		);

		fireEvent.click( screen.getByText( 'Submit message' ) );

		expect( uploadImagesToWordPress ).not.toHaveBeenCalled();
		expect( recordBigSkyTracksEvent ).not.toHaveBeenCalledWith(
			'jetpack_big_sky_chat_input_send_message',
			expect.anything()
		);
	} );

	it( 'ignores staged images on reader chat', async () => {
		mockIsReaderChatAgent.mockReturnValue( true );
		const uploadImagesToWordPress = vi.fn();
		const { onSubmit } = mockUseAgentChat();

		renderWithImageUpload(
			createImageUpload( {
				pendingImages: [ { id: 'p1' } ],
				uploadImagesToWordPress,
			} )
		);

		fireEvent.click( screen.getByText( 'Submit message' ) );

		await waitFor( () => {
			expect( onSubmit ).toHaveBeenCalledWith( 'Describe these images' );
		} );
		expect( uploadImagesToWordPress ).not.toHaveBeenCalled();
	} );

	it( 'keeps regenerate disabled unless a provider opts in', () => {
		render( chat() );

		expect( mockUseRegenerateAction ).toHaveBeenCalledWith(
			expect.objectContaining( { enabled: false } )
		);
	} );

	it( 'derives and deduplicates checkpoint actions for synthetic streaming messages', () => {
		const checkpointAction = {
			id: 'checkpoint',
			label: 'Undo',
			onClick: vi.fn(),
			order: 1,
		};
		const createOutcomeMessage = ( id: string, actions?: unknown[] ) => ( {
			id,
			role: 'agent',
			content: [
				{
					type: 'text',
					text: JSON.stringify( {
						tool_id: 'big_sky__apply_block_edits',
						tool_call_id: 'tool-call-1',
						data: {
							result: { success: true, outcome: 'updated', message: 'Updated the block.' },
						},
					} ),
				},
			],
			timestamp: 1,
			archived: false,
			showIcon: true,
			...( actions ? { actions } : {} ),
		} );
		const getCheckpointActions = vi.fn( ( message: { id: string } ) =>
			message.id === 'agent-streaming-stale' ? [] : [ checkpointAction ]
		);
		mockUseCheckpointAction.mockReturnValue( getCheckpointActions );
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( {
				messages: [
					createOutcomeMessage( 'agent-streaming-new' ),
					createOutcomeMessage( 'agent-streaming-duplicate', [
						{ ...checkpointAction, label: 'Old Undo' },
					] ),
					createOutcomeMessage( 'agent-streaming-stale', [ checkpointAction ] ),
				],
			} )
		);

		render( chat() );

		const messages = mockAgentChat.mock.calls[ 0 ][ 0 ].messages as Array< {
			id: string;
			actions?: Array< { id: string; label: string } >;
		} >;
		const getCheckpointActionsFromMessage = ( id: string ) =>
			messages
				.find( ( message ) => message.id === id )
				?.actions?.filter( ( action ) => action.id === 'checkpoint' ) ?? [];

		expect( getCheckpointActionsFromMessage( 'agent-streaming-new' ) ).toEqual( [
			expect.objectContaining( { id: 'checkpoint', label: 'Undo' } ),
		] );
		expect( getCheckpointActionsFromMessage( 'agent-streaming-duplicate' ) ).toEqual( [
			expect.objectContaining( { id: 'checkpoint', label: 'Undo' } ),
		] );
		expect( getCheckpointActionsFromMessage( 'agent-streaming-stale' ) ).toEqual( [] );
		expect( getCheckpointActions ).toHaveBeenCalledWith(
			expect.objectContaining( {
				id: 'agent-streaming-new',
				content: expect.arrayContaining( [
					expect.objectContaining( {
						text: expect.stringContaining( 'big_sky__apply_block_edits' ),
					} ),
				] ),
			} )
		);
	} );

	it( 'hides checkpoint controls and dims the edit message after a later user message', () => {
		const checkpointMessage = createCheckpointMessage( 'agent-checkpoint', 'history-checkpoint' );
		mockCheckpointActions();
		const initialMessages = [ userMessage, checkpointMessage ];
		mockUseAgentChat.mockReturnValue( agentChatReturn( { messages: initialMessages } ) );
		const view = render( chat() );

		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps ).toHaveProperty(
			'onUndo'
		);
		expect( getDisplayedMessage( checkpointMessage.id ).disabled ).toBeUndefined();

		const contextOnlyMessage = {
			id: 'context-only',
			role: 'user',
			content: [ { type: 'context' } ],
			timestamp: 2,
		};
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ ...initialMessages, contextOnlyMessage ] } )
		);
		view.rerender( chat() );
		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps ).toHaveProperty(
			'onUndo'
		);
		expect( getDisplayedMessage( checkpointMessage.id ).disabled ).toBeUndefined();

		const nextUserMessage = {
			id: 'user-2',
			role: 'user',
			content: [ { type: 'text', text: 'Make another edit' } ],
			timestamp: 3,
		};
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ ...initialMessages, contextOnlyMessage, nextUserMessage ] } )
		);
		view.rerender( chat() );

		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.label ).toBe( 'Updated' );
		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps ).toMatchObject( {
			disabled: true,
		} );
		expect(
			getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps
		).not.toHaveProperty( 'onUndo' );
		expect(
			getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps
		).not.toHaveProperty( 'onRedo' );
		expect( getDisplayedMessage( checkpointMessage.id ).disabled ).toBe( true );
		expect( getDisplayedMessage( nextUserMessage.id ).disabled ).toBeUndefined();
	} );

	it( 'dims a superseded streamed checkpoint message when its action is already hidden', async () => {
		mockCheckpointActions();
		const view = render( chat() );
		const checkpointId = 'hidden-streamed-checkpoint';
		const taskId = 'task-hidden-streamed-checkpoint';
		const finalMessageId = 'agent-hidden-streamed-checkpoint';

		await act( async () => {
			await mockAgentChatConfig?.onTaskUpdate?.(
				createWorkingCheckpointUpdate( taskId, createJetpackCheckpointResult( checkpointId ) )
			);
			await mockAgentChatConfig?.onTaskUpdate?.(
				createCompletedCheckpointUpdate( taskId, finalMessageId )
			);
		} );

		const finalMessage = {
			id: finalMessageId,
			role: 'agent' as const,
			content: [ { type: 'text' as const, text: 'The paragraph has been updated.' } ],
			timestamp: 2,
		};
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, finalMessage ] } )
		);
		view.rerender( chat() );

		expect( getDisplayedCheckpointAction( finalMessage.id )?.componentProps ).toHaveProperty(
			'onUndo'
		);
		expect( getDisplayedMessage( finalMessage.id ).disabled ).toBeUndefined();
		mockInvalidatedCheckpointIds.add( checkpointId );

		const nextUserMessage = {
			id: 'user-after-hidden-checkpoint',
			role: 'user',
			content: [ { type: 'text', text: 'What did you change?' } ],
			timestamp: 3,
		};
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( {
				messages: [ userMessage, finalMessage, nextUserMessage ],
			} )
		);
		view.rerender( chat() );

		expect( getDisplayedCheckpointAction( finalMessage.id )?.label ).toBe( 'Updated' );
		expect( getDisplayedCheckpointAction( finalMessage.id )?.componentProps ).not.toHaveProperty(
			'disabled'
		);
		expect( getDisplayedCheckpointAction( finalMessage.id )?.componentProps ).not.toHaveProperty(
			'onUndo'
		);
		expect( getDisplayedMessage( finalMessage.id ).disabled ).toBe( true );
		expect( getDisplayedMessage( nextUserMessage.id ).disabled ).toBeUndefined();
	} );

	it( 'dims streamed final prose when its checkpoint action is unavailable', async () => {
		mockUseCheckpointAction.mockReturnValue( () => [] );
		const view = render( chat() );
		const taskId = 'task-unavailable-streamed-checkpoint';
		const finalMessageId = 'agent-unavailable-streamed-checkpoint';

		await act( async () => {
			await mockAgentChatConfig?.onTaskUpdate?.(
				createWorkingCheckpointUpdate(
					taskId,
					createJetpackCheckpointResult( 'unavailable-streamed-checkpoint' )
				)
			);
			await mockAgentChatConfig?.onTaskUpdate?.(
				createCompletedCheckpointUpdate( taskId, finalMessageId )
			);
		} );

		const finalMessage = {
			id: finalMessageId,
			role: 'agent' as const,
			content: [ { type: 'text' as const, text: 'The paragraph has been updated.' } ],
			timestamp: 2,
		};
		const nextUserMessage = {
			id: 'user-after-unavailable-streamed-checkpoint',
			role: 'user',
			content: [ { type: 'text', text: 'What did you change?' } ],
			timestamp: 3,
		};
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, finalMessage, nextUserMessage ] } )
		);
		view.rerender( chat() );

		expect( getDisplayedCheckpointAction( finalMessage.id ) ).toBeUndefined();
		expect( getDisplayedMessage( finalMessage.id ).disabled ).toBe( true );
		expect( getDisplayedMessage( nextUserMessage.id ).disabled ).toBeUndefined();
	} );

	it( 'dims a persisted raw checkpoint message after a later user message', () => {
		const persistedCheckpointMessage = {
			id: 'agent-persisted-checkpoint',
			role: 'agent' as const,
			content: [
				{ type: 'text' as const, text: createJetpackCheckpointResult( 'persisted-checkpoint' ) },
			],
			timestamp: 2,
		};
		const nextUserMessage = {
			id: 'user-after-persisted-checkpoint',
			role: 'user',
			content: [ { type: 'text', text: 'What did you change?' } ],
			timestamp: 3,
		};
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( {
				messages: [ userMessage, persistedCheckpointMessage, nextUserMessage ],
			} )
		);

		render( chat() );

		expect( getDisplayedMessage( persistedCheckpointMessage.id ).disabled ).toBe( true );
		expect( getDisplayedMessage( nextUserMessage.id ).disabled ).toBeUndefined();
	} );

	it( 'dims a persisted checkpoint action after a later user message', () => {
		const persistedCheckpointMessage = {
			id: 'agent-persisted-checkpoint-action',
			role: 'agent' as const,
			content: [ { type: 'text' as const, text: 'The paragraph has been updated.' } ],
			timestamp: 2,
			actions: [
				{
					type: 'component' as const,
					id: 'checkpoint',
					label: 'Updated',
					component: () => null,
					order: 1,
				},
			],
		};
		const nextUserMessage = {
			id: 'user-after-persisted-checkpoint-action',
			role: 'user',
			content: [ { type: 'text', text: 'What did you change?' } ],
			timestamp: 3,
		};
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( {
				messages: [ userMessage, persistedCheckpointMessage, nextUserMessage ],
			} )
		);

		render( chat() );

		expect( getDisplayedMessage( persistedCheckpointMessage.id ).disabled ).toBe( true );
		expect( getDisplayedMessage( nextUserMessage.id ).disabled ).toBeUndefined();
	} );

	it( 'hides checkpoint controls in loaded conversation history', () => {
		const checkpointMessage = createCheckpointMessage(
			'agent-history',
			`loaded-history-checkpoint-${ Date.now() }`
		);
		const checkpointId = mockGetCheckpointIdForMessage( checkpointMessage )!;
		const checkpointResult = checkpointMessage.content[ 0 ].text;
		const loadMessages = vi.fn();
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { loadMessages, messages: [ checkpointMessage ] } )
		);

		const view = render( chat() );
		act( () => {
			mockConversationConfig?.onSuccess?.(
				[
					{
						messageId: checkpointMessage.id,
						role: 'agent',
						parts: [ { type: 'text', text: checkpointResult } ],
						kind: 'message',
					},
				],
				'history-session'
			);
		} );

		expect( mockInvalidateCheckpointAction ).toHaveBeenCalledWith( checkpointId );
		expect( loadMessages ).toHaveBeenCalledWith(
			expect.arrayContaining( [ expect.objectContaining( { messageId: checkpointMessage.id } ) ] )
		);
		view.rerender( chat() );
		expect( getDisplayedMessage( checkpointMessage.id ).disabled ).toBeUndefined();
	} );

	it( 'updates the checkpoint status when native Undo and Redo stores notify separately', () => {
		const checkpointMessage = createCheckpointMessage(
			'agent-native-undo',
			'native-undo-checkpoint'
		);
		let canSwapCheckpoint = true;
		const checkpoint = {
			getLastEditorState: vi.fn(),
			setCheckpoint: vi.fn(),
			addCheckpointKeys: vi.fn(),
			restoreCheckpoint: vi.fn().mockResolvedValue( undefined ),
			canSwapCheckpoint: vi.fn( () => canSwapCheckpoint ),
			swapCheckpoint: vi.fn().mockResolvedValue( undefined ),
			addNewPageToCheckpoint: vi.fn(),
			addPageRenameToCheckpoint: vi.fn(),
			addPageRemovalToCheckpoint: vi.fn(),
			getLatestUserMessageId: vi.fn(),
			clearCheckpoint: vi.fn(),
			hasCheckpoint: vi.fn().mockReturnValue( true ),
		};
		const useCheckpoint = () => checkpoint;
		mockCheckpointActions();
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, checkpointMessage ] } )
		);
		render( chat( { useCheckpoint } ) );

		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.label ).toBe(
			'Updated and Undo'
		);
		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps ).toHaveProperty(
			'onUndo'
		);

		act( () => {
			mockHasEditorRedo = true;
			mockDataStoreSubscribers.forEach( ( notify ) => notify() );
		} );
		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.label ).toBe( 'Updated' );
		expect(
			getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps
		).not.toHaveProperty( 'onUndo' );
		expect(
			getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps
		).not.toHaveProperty( 'onRedo' );
		expect( mockInvalidateCheckpointAction ).not.toHaveBeenCalledWith( 'native-undo-checkpoint' );

		act( () => {
			canSwapCheckpoint = false;
			mockEditorBlocks = [ { clientId: 'native-undo-block' } ];
			mockDataStoreSubscribers.forEach( ( notify ) => notify() );
		} );
		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.label ).toBe( 'Reverted' );
		expect(
			getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps
		).not.toHaveProperty( 'onUndo' );
		expect(
			getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps
		).not.toHaveProperty( 'onRedo' );
		expect( mockInvalidateCheckpointAction ).toHaveBeenCalledWith( 'native-undo-checkpoint' );

		act( () => {
			mockHasEditorRedo = false;
			mockDataStoreSubscribers.forEach( ( notify ) => notify() );
		} );
		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.label ).toBe( 'Reverted' );

		act( () => {
			canSwapCheckpoint = true;
			mockEditorBlocks = [ { clientId: 'native-redo-block' } ];
			mockDataStoreSubscribers.forEach( ( notify ) => notify() );
		} );
		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.label ).toBe( 'Updated' );
		expect(
			getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps
		).not.toHaveProperty( 'onUndo' );
		expect(
			getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps
		).not.toHaveProperty( 'onRedo' );
		expect( mockInvalidateCheckpointAction ).toHaveBeenLastCalledWith( 'native-undo-checkpoint' );
	} );

	it( 'keeps a pending native Undo hidden and dims it after a later user message', () => {
		const checkpointMessage = createCheckpointMessage(
			'agent-pending-native-undo',
			'pending-native-undo-checkpoint'
		);
		const checkpoint = {
			getLastEditorState: vi.fn(),
			setCheckpoint: vi.fn(),
			addCheckpointKeys: vi.fn(),
			restoreCheckpoint: vi.fn().mockResolvedValue( undefined ),
			canSwapCheckpoint: vi.fn().mockReturnValue( true ),
			swapCheckpoint: vi.fn().mockResolvedValue( undefined ),
			addNewPageToCheckpoint: vi.fn(),
			addPageRenameToCheckpoint: vi.fn(),
			addPageRemovalToCheckpoint: vi.fn(),
			getLatestUserMessageId: vi.fn(),
			clearCheckpoint: vi.fn(),
			hasCheckpoint: vi.fn().mockReturnValue( true ),
		};
		const useCheckpoint = () => checkpoint;
		mockCheckpointActions();
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, checkpointMessage ] } )
		);
		const view = render( chat( { useCheckpoint } ) );

		act( () => {
			mockHasEditorRedo = true;
			mockDataStoreSubscribers.forEach( ( notify ) => notify() );
		} );
		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.label ).toBe( 'Updated' );

		mockUseAgentChat.mockReturnValue(
			agentChatReturn( {
				messages: [
					userMessage,
					checkpointMessage,
					{
						id: 'user-after-pending-native-undo',
						role: 'user',
						content: [ { type: 'text', text: 'Make another edit' } ],
						timestamp: 2,
					},
				],
			} )
		);
		view.rerender( chat( { useCheckpoint } ) );

		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.label ).toBe( 'Updated' );
		expect(
			getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps
		).not.toHaveProperty( 'disabled' );
		expect(
			getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps
		).not.toHaveProperty( 'onUndo' );
		expect(
			getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps
		).not.toHaveProperty( 'onRedo' );
		expect( getDisplayedMessage( checkpointMessage.id ).disabled ).toBe( true );
		expect( mockInvalidateCheckpointAction ).toHaveBeenCalledWith(
			'pending-native-undo-checkpoint'
		);

		act( () => {
			mockHasEditorRedo = false;
			mockDataStoreSubscribers.forEach( ( notify ) => notify() );
		} );
		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.label ).toBe( 'Updated' );
		expect(
			getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps
		).not.toHaveProperty( 'disabled' );
		expect( getDisplayedMessage( checkpointMessage.id ).disabled ).toBe( true );
	} );

	it( 'updates the checkpoint status when native Undo stores notify together', () => {
		const checkpointMessage = createCheckpointMessage(
			'agent-native-undo-combined',
			'native-undo-combined-checkpoint'
		);
		let canSwapCheckpoint = true;
		const checkpoint = {
			getLastEditorState: vi.fn(),
			setCheckpoint: vi.fn(),
			addCheckpointKeys: vi.fn(),
			restoreCheckpoint: vi.fn().mockResolvedValue( undefined ),
			canSwapCheckpoint: vi.fn( () => canSwapCheckpoint ),
			swapCheckpoint: vi.fn().mockResolvedValue( undefined ),
			addNewPageToCheckpoint: vi.fn(),
			addPageRenameToCheckpoint: vi.fn(),
			addPageRemovalToCheckpoint: vi.fn(),
			getLatestUserMessageId: vi.fn(),
			clearCheckpoint: vi.fn(),
			hasCheckpoint: vi.fn().mockReturnValue( true ),
		};
		const useCheckpoint = () => checkpoint;
		mockCheckpointActions();
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, checkpointMessage ] } )
		);
		render( chat( { useCheckpoint } ) );

		act( () => {
			mockHasEditorRedo = true;
			canSwapCheckpoint = false;
			mockEditorBlocks = [ { clientId: 'native-undo-combined-block' } ];
			mockDataStoreSubscribers.forEach( ( notify ) => notify() );
		} );

		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.label ).toBe( 'Reverted' );
		expect( mockSetCheckpointActionReverted ).toHaveBeenCalledWith(
			'native-undo-combined-checkpoint',
			true
		);
	} );

	it( 'keeps a source-drifted checkpoint Updated across later native history', () => {
		const checkpointMessage = createCheckpointMessage(
			'agent-source-drift-native-history',
			'source-drift-native-history-checkpoint'
		);
		let canSwapCheckpoint = true;
		const checkpoint = {
			getLastEditorState: vi.fn(),
			setCheckpoint: vi.fn(),
			addCheckpointKeys: vi.fn(),
			restoreCheckpoint: vi.fn().mockResolvedValue( undefined ),
			canSwapCheckpoint: vi.fn( () => canSwapCheckpoint ),
			swapCheckpoint: vi.fn().mockResolvedValue( undefined ),
			addNewPageToCheckpoint: vi.fn(),
			addPageRenameToCheckpoint: vi.fn(),
			addPageRemovalToCheckpoint: vi.fn(),
			getLatestUserMessageId: vi.fn(),
			clearCheckpoint: vi.fn(),
			hasCheckpoint: vi.fn().mockReturnValue( true ),
		};
		const useCheckpoint = () => checkpoint;
		mockCheckpointActions();
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, checkpointMessage ] } )
		);
		const view = render( chat( { useCheckpoint } ) );

		canSwapCheckpoint = false;
		mockEditorBlocks = [ { clientId: 'manually-drifted-block' } ];
		view.rerender( chat( { useCheckpoint } ) );
		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.label ).toBe( 'Updated' );

		mockHasEditorRedo = true;
		view.rerender( chat( { useCheckpoint } ) );
		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.label ).toBe( 'Updated' );

		canSwapCheckpoint = true;
		mockEditorBlocks = [ { clientId: 'restored-ai-state-block' } ];
		view.rerender( chat( { useCheckpoint } ) );
		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.label ).toBe( 'Updated' );

		mockHasEditorRedo = false;
		view.rerender( chat( { useCheckpoint } ) );
		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.label ).toBe( 'Updated' );
		expect( mockSetCheckpointActionReverted ).not.toHaveBeenCalledWith(
			'source-drift-native-history-checkpoint',
			true
		);
	} );

	it( 'does not treat later source drift as a delayed native Undo', () => {
		const checkpointMessage = createCheckpointMessage(
			'agent-unrelated-native-history',
			'unrelated-native-history-checkpoint'
		);
		let canSwapCheckpoint = true;
		const checkpoint = {
			getLastEditorState: vi.fn(),
			setCheckpoint: vi.fn(),
			addCheckpointKeys: vi.fn(),
			restoreCheckpoint: vi.fn().mockResolvedValue( undefined ),
			canSwapCheckpoint: vi.fn( () => canSwapCheckpoint ),
			swapCheckpoint: vi.fn().mockResolvedValue( undefined ),
			addNewPageToCheckpoint: vi.fn(),
			addPageRenameToCheckpoint: vi.fn(),
			addPageRemovalToCheckpoint: vi.fn(),
			getLatestUserMessageId: vi.fn(),
			clearCheckpoint: vi.fn(),
			hasCheckpoint: vi.fn().mockReturnValue( true ),
		};
		const useCheckpoint = () => checkpoint;
		mockCheckpointActions();
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, checkpointMessage ] } )
		);
		render( chat( { useCheckpoint } ) );

		act( () => {
			mockHasEditorRedo = true;
			mockEditorBlocks = [ { clientId: 'unrelated-native-undo-block' } ];
			mockDataStoreSubscribers.forEach( ( notify ) => notify() );
		} );
		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.label ).toBe( 'Updated' );
		expect(
			getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps
		).not.toHaveProperty( 'onUndo' );
		expect(
			getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps
		).not.toHaveProperty( 'onRedo' );

		act( () => {
			mockEditorBlocks = [ { clientId: 'settled-unrelated-native-undo-block' } ];
			mockDataStoreSubscribers.forEach( ( notify ) => notify() );
		} );
		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.label ).toBe(
			'Updated and Undo'
		);
		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps ).toHaveProperty(
			'onUndo'
		);

		act( () => {
			canSwapCheckpoint = false;
			mockEditorBlocks = [ { clientId: 'later-source-drift-block' } ];
			mockDataStoreSubscribers.forEach( ( notify ) => notify() );
		} );
		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.label ).toBe( 'Updated' );
		expect(
			getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps
		).not.toHaveProperty( 'onUndo' );
		expect(
			getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps
		).not.toHaveProperty( 'onRedo' );
		expect( mockInvalidateCheckpointAction ).toHaveBeenCalledWith(
			'unrelated-native-history-checkpoint'
		);
		expect( getDisplayedMessage( checkpointMessage.id ).disabled ).toBeUndefined();
		expect( mockSetCheckpointActionReverted ).not.toHaveBeenCalledWith(
			'unrelated-native-history-checkpoint',
			true
		);

		act( () => {
			canSwapCheckpoint = true;
			mockEditorBlocks = [ { clientId: 'later-restored-ai-state-block' } ];
			mockDataStoreSubscribers.forEach( ( notify ) => notify() );
		} );
		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.label ).toBe( 'Updated' );
		expect(
			getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps
		).not.toHaveProperty( 'onUndo' );
		expect(
			getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps
		).not.toHaveProperty( 'onRedo' );
	} );

	it( 'does not mark an unsupported checkpoint Reverted after native Undo', () => {
		const checkpointMessage = createCheckpointMessage(
			'agent-unsupported-native-undo',
			'unsupported-native-undo-checkpoint'
		);
		const checkpoint = {
			getLastEditorState: vi.fn(),
			setCheckpoint: vi.fn(),
			addCheckpointKeys: vi.fn(),
			restoreCheckpoint: vi.fn().mockResolvedValue( undefined ),
			addNewPageToCheckpoint: vi.fn(),
			addPageRenameToCheckpoint: vi.fn(),
			addPageRemovalToCheckpoint: vi.fn(),
			getLatestUserMessageId: vi.fn(),
			clearCheckpoint: vi.fn(),
			hasCheckpoint: vi.fn().mockReturnValue( true ),
		};
		const useCheckpoint = () => checkpoint;
		mockCheckpointActions();
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, checkpointMessage ] } )
		);
		render( chat( { useCheckpoint } ) );

		act( () => {
			mockHasEditorRedo = true;
			mockDataStoreSubscribers.forEach( ( notify ) => notify() );
		} );

		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.label ).toBe( 'Updated' );
		expect( mockSetCheckpointActionReverted ).not.toHaveBeenCalledWith(
			'unsupported-native-undo-checkpoint',
			true
		);
	} );

	it( 'hides checkpoint controls when the editor content drifts without Gutenberg Undo', async () => {
		const checkpointMessage = createCheckpointMessage(
			'agent-editor-drift',
			'editor-drift-checkpoint',
			'text-content'
		);
		let canSwapCheckpoint = true;
		const checkpoint = {
			getLastEditorState: vi.fn(),
			setCheckpoint: vi.fn(),
			addCheckpointKeys: vi.fn(),
			restoreCheckpoint: vi.fn().mockResolvedValue( undefined ),
			canSwapCheckpoint: vi.fn( () => canSwapCheckpoint ),
			swapCheckpoint: vi.fn().mockResolvedValue( undefined ),
			addNewPageToCheckpoint: vi.fn(),
			addPageRenameToCheckpoint: vi.fn(),
			addPageRemovalToCheckpoint: vi.fn(),
			getLatestUserMessageId: vi.fn(),
			clearCheckpoint: vi.fn(),
			hasCheckpoint: vi.fn().mockReturnValue( true ),
		};
		const useCheckpoint = () => checkpoint;
		const actualUseCheckpointAction = (
			await vi.importActual< typeof import( '../../hooks/use-checkpoint-action' ) >(
				'../../hooks/use-checkpoint-action'
			)
		).default;
		mockUseCheckpointAction.mockImplementation( actualUseCheckpointAction );
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, checkpointMessage ] } )
		);
		render( chat( { useCheckpoint } ) );

		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps ).toHaveProperty(
			'onUndo'
		);

		act( () => {
			canSwapCheckpoint = false;
			mockEditorBlocks = [ { clientId: 'edited-block' } ];
			mockDataStoreSubscribers.forEach( ( notify ) => notify() );
		} );

		expect( checkpoint.canSwapCheckpoint ).toHaveBeenLastCalledWith( 'editor-drift-checkpoint' );
		expect( mockInvalidateCheckpointAction ).toHaveBeenCalledWith( 'editor-drift-checkpoint' );
		const actionAfterDrift = getDisplayedCheckpointAction( checkpointMessage.id );
		expect( actionAfterDrift?.label ).toBe( 'Updated' );
		const staleOnUndo = actionAfterDrift?.componentProps?.onUndo;
		// Exercise the unfixed path so the failed-event assertion below is meaningful.
		if ( typeof staleOnUndo === 'function' ) {
			await act( async () => staleOnUndo() );
		}
		expect( actionAfterDrift?.componentProps ).not.toHaveProperty( 'onUndo' );
		expect( actionAfterDrift?.componentProps ).not.toHaveProperty( 'onRedo' );
		expect( checkpoint.swapCheckpoint ).not.toHaveBeenCalled();
		expect( recordBigSkyTracksEvent ).not.toHaveBeenCalledWith(
			'jetpack_big_sky_restore_checkpoint_action',
			expect.objectContaining( { id: 'editor-drift-checkpoint', outcome: 'failed' } )
		);

		const canSwapCallCount = checkpoint.canSwapCheckpoint.mock.calls.length;
		act( () => {
			canSwapCheckpoint = true;
			mockEditorBlocks = [ { clientId: 'edited-again' } ];
			mockDataStoreSubscribers.forEach( ( notify ) => notify() );
		} );
		expect( checkpoint.canSwapCheckpoint ).toHaveBeenCalledTimes( canSwapCallCount );
		expect(
			getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps
		).not.toHaveProperty( 'onUndo' );
	} );

	it( 'removes a stale rendered Undo when drift is detected on click', async () => {
		const checkpointMessage = createCheckpointMessage(
			'agent-stale-click',
			'stale-click-checkpoint',
			'text-content'
		);
		let canSwapCheckpoint = true;
		const checkpoint = {
			getLastEditorState: vi.fn(),
			setCheckpoint: vi.fn(),
			addCheckpointKeys: vi.fn(),
			restoreCheckpoint: vi.fn().mockResolvedValue( undefined ),
			canSwapCheckpoint: vi.fn( () => canSwapCheckpoint ),
			swapCheckpoint: vi.fn().mockResolvedValue( undefined ),
			addNewPageToCheckpoint: vi.fn(),
			addPageRenameToCheckpoint: vi.fn(),
			addPageRemovalToCheckpoint: vi.fn(),
			getLatestUserMessageId: vi.fn(),
			clearCheckpoint: vi.fn(),
			hasCheckpoint: vi.fn().mockReturnValue( true ),
		};
		const useCheckpoint = () => checkpoint;
		const actualUseCheckpointAction = (
			await vi.importActual< typeof import( '../../hooks/use-checkpoint-action' ) >(
				'../../hooks/use-checkpoint-action'
			)
		).default;
		mockUseCheckpointAction.mockImplementation( actualUseCheckpointAction );
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, checkpointMessage ] } )
		);
		render( chat( { useCheckpoint } ) );

		const staleOnUndo = getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps
			?.onUndo;
		if ( typeof staleOnUndo !== 'function' ) {
			throw new Error( 'Expected an Undo action.' );
		}

		canSwapCheckpoint = false;
		await act( async () => staleOnUndo() );

		expect( checkpoint.swapCheckpoint ).not.toHaveBeenCalled();
		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.label ).toBe( 'Updated' );
		expect(
			getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps
		).not.toHaveProperty( 'onUndo' );
		expect( recordBigSkyTracksEvent ).not.toHaveBeenCalled();
	} );

	it( 'keeps checkpoint controls while Undo swaps the editor content', async () => {
		const checkpointMessage = createCheckpointMessage(
			'agent-checkpoint-swap',
			'checkpoint-swap',
			'text-content'
		);
		let canSwapCheckpoint = true;
		let resolveSwap: ( () => void ) | undefined;
		const checkpoint = {
			getLastEditorState: vi.fn(),
			setCheckpoint: vi.fn(),
			addCheckpointKeys: vi.fn(),
			restoreCheckpoint: vi.fn().mockResolvedValue( undefined ),
			canSwapCheckpoint: vi.fn( () => canSwapCheckpoint ),
			swapCheckpoint: vi.fn(
				() =>
					new Promise< void >( ( resolve ) => {
						canSwapCheckpoint = false;
						mockEditorBlocks = [ { clientId: 'restored-block' } ];
						mockDataStoreSubscribers.forEach( ( notify ) => notify() );
						resolveSwap = () => {
							canSwapCheckpoint = true;
							resolve();
						};
					} )
			),
			addNewPageToCheckpoint: vi.fn(),
			addPageRenameToCheckpoint: vi.fn(),
			addPageRemovalToCheckpoint: vi.fn(),
			getLatestUserMessageId: vi.fn(),
			clearCheckpoint: vi.fn(),
			hasCheckpoint: vi.fn().mockReturnValue( true ),
		};
		const useCheckpoint = () => checkpoint;
		const actualUseCheckpointAction = (
			await vi.importActual< typeof import( '../../hooks/use-checkpoint-action' ) >(
				'../../hooks/use-checkpoint-action'
			)
		).default;
		mockUseCheckpointAction.mockImplementation( actualUseCheckpointAction );
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, checkpointMessage ] } )
		);
		render( chat( { useCheckpoint } ) );

		const onUndo = getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps?.onUndo;
		if ( typeof onUndo !== 'function' ) {
			throw new Error( 'Expected an Undo action.' );
		}

		let undoPromise!: Promise< boolean >;
		act( () => {
			undoPromise = onUndo() as Promise< boolean >;
		} );
		await act( async () => Promise.resolve() );

		expect( mockInvalidateCheckpointAction ).not.toHaveBeenCalledWith( 'checkpoint-swap' );
		await expect( onUndo() ).resolves.toBe( false );
		expect( checkpoint.swapCheckpoint ).toHaveBeenCalledTimes( 1 );
		expect( recordBigSkyTracksEvent ).not.toHaveBeenCalled();
		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps ).toHaveProperty(
			'onUndo'
		);

		await act( async () => {
			resolveSwap?.();
			await undoPromise;
		} );

		await waitFor( () => {
			const revertedAction = getDisplayedCheckpointAction( checkpointMessage.id );
			expect( revertedAction?.label ).toBe( 'Reverted and Redo' );
			expect( revertedAction?.componentProps ).toHaveProperty( 'onRedo' );
		} );
		expect( mockInvalidateCheckpointAction ).not.toHaveBeenCalledWith( 'checkpoint-swap' );
	} );

	it( 'keeps Redo when an inline Undo creates Gutenberg redo history', async () => {
		const checkpointMessage = createCheckpointMessage(
			'agent-inline-undo',
			'inline-undo-checkpoint',
			'text-content'
		);
		const checkpoint = {
			getLastEditorState: vi.fn(),
			setCheckpoint: vi.fn(),
			addCheckpointKeys: vi.fn(),
			restoreCheckpoint: vi.fn().mockResolvedValue( undefined ),
			canSwapCheckpoint: vi.fn().mockReturnValue( true ),
			swapCheckpoint: vi.fn( () => {
				mockHasEditorRedo = true;
				mockEditorBlocks = [ { clientId: 'inline-undo-restored-block' } ];
				mockDataStoreSubscribers.forEach( ( notify ) => notify() );
				return Promise.resolve();
			} ),
			addNewPageToCheckpoint: vi.fn(),
			addPageRenameToCheckpoint: vi.fn(),
			addPageRemovalToCheckpoint: vi.fn(),
			getLatestUserMessageId: vi.fn(),
			clearCheckpoint: vi.fn(),
			hasCheckpoint: vi.fn().mockReturnValue( true ),
		};
		const useCheckpoint = () => checkpoint;
		const actualUseCheckpointAction = (
			await vi.importActual< typeof import( '../../hooks/use-checkpoint-action' ) >(
				'../../hooks/use-checkpoint-action'
			)
		).default;
		mockUseCheckpointAction.mockImplementation( actualUseCheckpointAction );
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, checkpointMessage ] } )
		);
		render( chat( { useCheckpoint } ) );

		const onUndo = getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps?.onUndo;
		if ( typeof onUndo !== 'function' ) {
			throw new Error( 'Expected an Undo action.' );
		}

		await act( async () => {
			await onUndo();
		} );

		await waitFor( () => {
			const revertedAction = getDisplayedCheckpointAction( checkpointMessage.id );
			expect( revertedAction?.label ).toBe( 'Reverted and Redo' );
			expect( revertedAction?.componentProps ).toHaveProperty( 'onRedo' );
		} );
		expect( mockInvalidateCheckpointAction ).not.toHaveBeenCalledWith( 'inline-undo-checkpoint' );
	} );

	it( 'keeps an earlier Redo when Gutenberg history updates after inline Undo completes', async () => {
		const checkpointMessage = createCheckpointMessage(
			'agent-delayed-inline-undo',
			'delayed-inline-undo-checkpoint',
			'text-content'
		);
		const laterCheckpointMessage = createCheckpointMessage(
			'agent-later-checkpoint',
			'later-checkpoint',
			'text-content'
		);
		const checkpoint = createSwappableCheckpoint();
		checkpoint.swapCheckpoint.mockImplementation( () => {
			mockHasEditorRedo = true;
			return Promise.resolve();
		} );
		const useCheckpoint = () => checkpoint;
		const actualUseCheckpointAction = (
			await vi.importActual< typeof import( '../../hooks/use-checkpoint-action' ) >(
				'../../hooks/use-checkpoint-action'
			)
		).default;
		mockUseCheckpointAction.mockImplementation( actualUseCheckpointAction );
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( {
				messages: [ userMessage, checkpointMessage, laterCheckpointMessage ],
			} )
		);
		render( chat( { useCheckpoint } ) );

		const onUndo = getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps?.onUndo;
		if ( typeof onUndo !== 'function' ) {
			throw new Error( 'Expected an Undo action.' );
		}

		await act( async () => {
			await onUndo();
		} );
		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.label ).toBe(
			'Reverted and Redo'
		);

		act( () => {
			mockEditorBlocks = [ { clientId: 'delayed-inline-undo-restored-block' } ];
			mockDataStoreSubscribers.forEach( ( notify ) => notify() );
		} );

		const revertedAction = getDisplayedCheckpointAction( checkpointMessage.id );
		expect( revertedAction?.label ).toBe( 'Reverted and Redo' );
		expect( revertedAction?.componentProps ).toHaveProperty( 'onRedo' );
		expect( getDisplayedCheckpointAction( laterCheckpointMessage.id )?.label ).toBe(
			'Updated and Undo'
		);
		expect( mockInvalidateCheckpointAction ).not.toHaveBeenCalledWith(
			'delayed-inline-undo-checkpoint'
		);
		expect( mockInvalidateCheckpointAction ).not.toHaveBeenCalledWith( 'later-checkpoint' );
	} );

	it( 'does not attribute a later native Undo to an inline Undo without editor history', async () => {
		const checkpointMessage = createCheckpointMessage(
			'agent-inline-undo-without-history',
			'inline-undo-without-history-checkpoint',
			'text-content'
		);
		const laterCheckpointMessage = createCheckpointMessage(
			'agent-later-native-undo',
			'later-native-undo-checkpoint',
			'text-content'
		);
		let canSwapLaterCheckpoint = true;
		const checkpoint = createSwappableCheckpoint();
		checkpoint.canSwapCheckpoint.mockImplementation( ( checkpointId: string ) =>
			checkpointId === 'later-native-undo-checkpoint' ? canSwapLaterCheckpoint : true
		);
		const useCheckpoint = () => checkpoint;
		const actualUseCheckpointAction = (
			await vi.importActual< typeof import( '../../hooks/use-checkpoint-action' ) >(
				'../../hooks/use-checkpoint-action'
			)
		).default;
		mockUseCheckpointAction.mockImplementation( actualUseCheckpointAction );
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( {
				messages: [ userMessage, checkpointMessage, laterCheckpointMessage ],
			} )
		);
		render( chat( { useCheckpoint } ) );

		const onUndo = getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps?.onUndo;
		if ( typeof onUndo !== 'function' ) {
			throw new Error( 'Expected an Undo action.' );
		}
		await act( async () => {
			await onUndo();
		} );
		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.label ).toBe(
			'Reverted and Redo'
		);

		act( () => {
			canSwapLaterCheckpoint = false;
			mockHasEditorRedo = true;
			mockEditorBlocks = [ { clientId: 'later-native-undo-block' } ];
			mockDataStoreSubscribers.forEach( ( notify ) => notify() );
		} );

		expect( getDisplayedCheckpointAction( checkpointMessage.id )?.label ).toBe( 'Reverted' );
		expect( mockSetCheckpointActionReverted ).toHaveBeenCalledWith(
			'later-native-undo-checkpoint',
			true
		);
		expect( mockInvalidateCheckpointAction ).toHaveBeenCalledWith(
			'inline-undo-without-history-checkpoint'
		);
		expect( mockInvalidateCheckpointAction ).toHaveBeenCalledWith( 'later-native-undo-checkpoint' );
	} );

	it( 'invalidates a checkpoint that arrives after Gutenberg Undo', () => {
		const checkpointMessage = createCheckpointMessage(
			'agent-late-checkpoint',
			'late-native-undo-checkpoint'
		);
		mockCheckpointActions();
		mockUseAgentChat.mockReturnValue( agentChatReturn( { messages: [ userMessage ] } ) );
		const view = render( chat() );

		mockHasEditorRedo = true;
		view.rerender( chat() );
		mockHasEditorRedo = false;
		view.rerender( chat() );
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, checkpointMessage ] } )
		);
		view.rerender( chat() );

		expect( mockInvalidateCheckpointAction ).toHaveBeenCalledWith( 'late-native-undo-checkpoint' );
		expect(
			getDisplayedCheckpointAction( checkpointMessage.id )?.componentProps
		).not.toHaveProperty( 'onUndo' );
	} );

	it( 'allows checkpoint controls on a later user turn', () => {
		const firstCheckpoint = createCheckpointMessage( 'agent-first-turn', 'first-turn-checkpoint' );
		const secondCheckpoint = createCheckpointMessage(
			'agent-second-turn',
			'second-turn-checkpoint'
		);
		mockCheckpointActions();
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, firstCheckpoint ] } )
		);
		const view = render( chat() );

		mockHasEditorRedo = true;
		view.rerender( chat() );
		mockHasEditorRedo = false;
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( {
				messages: [
					userMessage,
					firstCheckpoint,
					{
						id: 'user-second-turn',
						role: 'user',
						content: [ { type: 'text', text: 'Make another edit' } ],
						timestamp: 2,
					},
					secondCheckpoint,
				],
			} )
		);
		view.rerender( chat() );

		expect( getDisplayedCheckpointAction( firstCheckpoint.id )?.label ).toBe( 'Updated' );
		expect( getDisplayedCheckpointAction( secondCheckpoint.id )?.componentProps ).toHaveProperty(
			'onUndo'
		);
	} );

	it( 'dims an earlier checkpoint while enabling a later turn', () => {
		const firstCheckpoint = createCheckpointMessage(
			'agent-disabled-first-turn',
			'disabled-first-turn-checkpoint'
		);
		const secondCheckpoint = createCheckpointMessage(
			'agent-enabled-second-turn',
			'enabled-second-turn-checkpoint'
		);
		mockCheckpointActions();
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, firstCheckpoint ] } )
		);
		const view = render( chat() );

		mockUseAgentChat.mockReturnValue(
			agentChatReturn( {
				messages: [
					userMessage,
					firstCheckpoint,
					{
						id: 'user-enabled-second-turn',
						role: 'user',
						content: [ { type: 'text', text: 'Make another edit' } ],
						timestamp: 2,
					},
					secondCheckpoint,
				],
			} )
		);
		view.rerender( chat() );

		expect( getDisplayedCheckpointAction( firstCheckpoint.id )?.label ).toBe( 'Updated' );
		expect( getDisplayedCheckpointAction( firstCheckpoint.id )?.componentProps ).toMatchObject( {
			disabled: true,
		} );
		expect( getDisplayedCheckpointAction( firstCheckpoint.id )?.componentProps ).not.toHaveProperty(
			'onUndo'
		);
		expect( getDisplayedMessage( firstCheckpoint.id ).disabled ).toBe( true );
		expect( getDisplayedCheckpointAction( secondCheckpoint.id )?.componentProps ).toHaveProperty(
			'onUndo'
		);
		expect( getDisplayedMessage( secondCheckpoint.id ).disabled ).toBeUndefined();
	} );

	it( 'keeps a streamed checkpoint when a fresh session is promoted after completion', async () => {
		mockAgentConfig = { agentId: 'wp-orchestrator', sessionId: '' };
		mockTabSessionId = 'stale-session-that-must-not-own-the-checkpoint';
		mockCheckpointActions();
		const view = render( chat() );
		const checkpointResult = createJetpackCheckpointResult(
			'checkpoint-session-promoted-after-completion'
		);

		await act( async () => {
			await mockAgentChatConfig?.onTaskUpdate?.(
				createWorkingCheckpointUpdate( 'task-session-promoted-after-completion', checkpointResult )
			);
			await mockAgentChatConfig?.onTaskUpdate?.(
				createCompletedCheckpointUpdate(
					'task-session-promoted-after-completion',
					'agent-session-promoted-after-completion'
				)
			);
		} );

		const finalMessage = {
			id: 'agent-session-promoted-after-completion',
			role: 'agent' as const,
			content: [ { type: 'text' as const, text: 'The paragraph has been updated.' } ],
			timestamp: 2,
			archived: false,
			showIcon: true,
		};
		mockAgentConfig = {
			agentId: 'wp-orchestrator',
			sessionId: 'server-session-promoted-after-completion',
		};
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, finalMessage ] } )
		);
		view.rerender( chat() );

		expect( getDisplayedCheckpointAction( finalMessage.id )?.label ).toBe( 'Updated and Undo' );
		expect( getDisplayedCheckpointAction( finalMessage.id )?.componentProps ).toHaveProperty(
			'onUndo'
		);
		act( () => {
			mockConversationConfig?.onSuccess?.(
				[
					{
						messageId: finalMessage.id,
						role: 'agent',
						parts: [ { type: 'text', text: finalMessage.content[ 0 ].text } ],
						kind: 'message',
					},
				],
				'server-session-promoted-after-completion'
			);
		} );
		expect( mockInvalidateCheckpointAction ).not.toHaveBeenCalled();
		view.rerender( chat() );
		expect( getDisplayedCheckpointAction( finalMessage.id )?.componentProps ).toHaveProperty(
			'onUndo'
		);
		view.unmount();
		const remountLoadMessages = vi.fn();
		mockUseAgentChat.mockReturnValue( agentChatReturn( { loadMessages: remountLoadMessages } ) );
		const remountedView = render( chat() );
		act( () => {
			mockConversationConfig?.onSuccess?.(
				[
					{
						messageId: finalMessage.id,
						role: 'agent',
						parts: [ { type: 'text', text: finalMessage.content[ 0 ].text } ],
						kind: 'message',
					},
				],
				'server-session-promoted-after-completion'
			);
		} );
		expect( remountLoadMessages ).toHaveBeenCalled();
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, finalMessage ] } )
		);
		remountedView.rerender( chat() );
		expect( getDisplayedCheckpointAction( finalMessage.id )?.componentProps ).toHaveProperty(
			'onUndo'
		);

		const laterUserMessage = {
			id: 'user-after-promoted-session',
			role: 'user',
			content: [ { type: 'text', text: 'What did you change?' } ],
			timestamp: 3,
		};
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, finalMessage, laterUserMessage ] } )
		);
		remountedView.rerender( chat() );

		expect( getDisplayedCheckpointAction( finalMessage.id )?.label ).toBe( 'Updated' );
		expect( getDisplayedCheckpointAction( finalMessage.id )?.componentProps ).toMatchObject( {
			disabled: true,
		} );
		expect( getDisplayedCheckpointAction( finalMessage.id )?.componentProps ).not.toHaveProperty(
			'onUndo'
		);
		expect( getDisplayedMessage( finalMessage.id ).disabled ).toBe( true );
		expect( getDisplayedMessage( laterUserMessage.id ).disabled ).toBeUndefined();
		act( () => {
			mockConversationConfig?.onSuccess?.(
				[
					{
						messageId: finalMessage.id,
						role: 'agent',
						parts: [ { type: 'text', text: finalMessage.content[ 0 ].text } ],
						kind: 'message',
					},
				],
				'server-session-promoted-after-completion'
			);
		} );
		remountedView.rerender( chat() );
		expect( mockInvalidateCheckpointAction ).not.toHaveBeenCalled();
		expect( getDisplayedCheckpointAction( finalMessage.id )?.componentProps ).toMatchObject( {
			disabled: true,
		} );
		expect( getDisplayedMessage( finalMessage.id ).disabled ).toBe( true );
		remountedView.unmount();
		const coldView = render( chat() );
		expect( getDisplayedCheckpointAction( finalMessage.id )?.componentProps ).toMatchObject( {
			disabled: true,
		} );
		expect( getDisplayedMessage( finalMessage.id ).disabled ).toBe( true );

		mockAgentConfig = {
			agentId: 'wp-orchestrator',
			sessionId: 'different-server-session',
		};
		coldView.rerender( chat() );
		expect( getDisplayedCheckpointAction( finalMessage.id ) ).toBeUndefined();
		expect( getDisplayedMessage( finalMessage.id ).disabled ).toBeUndefined();

		mockInvalidateCheckpointAction.mockClear();
		mockAgentConfig = {
			agentId: 'wp-orchestrator',
			sessionId: 'server-session-promoted-after-completion',
		};
		coldView.rerender( chat() );
		act( () => {
			mockConversationConfig?.onSuccess?.(
				[
					{
						messageId: finalMessage.id,
						role: 'agent',
						parts: [ { type: 'text', text: finalMessage.content[ 0 ].text } ],
						kind: 'message',
					},
				],
				'server-session-promoted-after-completion'
			);
		} );
		expect( mockInvalidateCheckpointAction ).toHaveBeenCalledWith(
			'checkpoint-session-promoted-after-completion'
		);
	} );

	it( 'keeps in-flight streamed checkpoints when a fresh session is promoted', async () => {
		mockAgentConfig = { agentId: 'wp-orchestrator', sessionId: '' };
		mockTabSessionId = 'stale-session-that-must-not-own-the-in-flight-checkpoint';
		mockCheckpointActions();
		const view = render( chat() );
		const onTaskUpdateBeforePromotion = mockAgentChatConfig?.onTaskUpdate;

		await act( async () => {
			await onTaskUpdateBeforePromotion?.(
				createWorkingCheckpointUpdate(
					'task-started-before-session-promotion',
					createJetpackCheckpointResult( 'checkpoint-started-before-session-promotion' )
				)
			);
		} );

		mockAgentConfig = {
			agentId: 'wp-orchestrator',
			sessionId: 'server-session-promoted-in-flight',
		};
		view.rerender( chat() );

		await act( async () => {
			await onTaskUpdateBeforePromotion?.(
				createWorkingCheckpointUpdate(
					'task-delivered-after-session-promotion',
					createJetpackCheckpointResult( 'checkpoint-delivered-after-session-promotion' )
				)
			);
			await onTaskUpdateBeforePromotion?.(
				createCompletedCheckpointUpdate(
					'task-started-before-session-promotion',
					'agent-started-before-session-promotion'
				)
			);
			await onTaskUpdateBeforePromotion?.(
				createCompletedCheckpointUpdate(
					'task-delivered-after-session-promotion',
					'agent-delivered-after-session-promotion'
				)
			);
		} );

		const finalMessageStartedBeforePromotion = {
			id: 'agent-started-before-session-promotion',
			role: 'agent' as const,
			content: [ { type: 'text' as const, text: 'The paragraph has been updated.' } ],
			timestamp: 2,
			archived: false,
			showIcon: true,
		};
		const finalMessageDeliveredAfterPromotion = {
			...finalMessageStartedBeforePromotion,
			id: 'agent-delivered-after-session-promotion',
			timestamp: 3,
		};
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( {
				messages: [
					userMessage,
					finalMessageStartedBeforePromotion,
					finalMessageDeliveredAfterPromotion,
				],
			} )
		);
		view.rerender( chat() );

		for ( const finalMessage of [
			finalMessageStartedBeforePromotion,
			finalMessageDeliveredAfterPromotion,
		] ) {
			expect( getDisplayedCheckpointAction( finalMessage.id )?.label ).toBe( 'Updated and Undo' );
			expect( getDisplayedCheckpointAction( finalMessage.id )?.componentProps ).toHaveProperty(
				'onUndo'
			);
		}
	} );

	describe( 'retried block edits', () => {
		const noChangeOutcome = {
			id: 'no-change-outcome',
			role: 'agent' as const,
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify( {
						tool_id: 'big_sky__apply_block_edits',
						tool_call_id: 'tool-call-1',
						data: { result: { success: true, outcome: 'no-changes' } },
					} ),
				},
			],
			timestamp: 1,
			archived: false,
			showIcon: true,
		};
		const retryUpdate = {
			id: 'task-retry',
			status: {
				state: 'working',
				message: {
					messageId: 'retry-progress',
					role: 'agent',
					kind: 'message',
					parts: [
						{
							type: 'data',
							data: { summary: 'Adjusting my approach…', retryingToolCallId: 'tool-call-1' },
						},
					],
				},
			},
			final: false,
			kind: 'status',
		} as unknown as TaskUpdate;
		// The converter is mocked, so check the retries the chat hands it.
		const isToolCallRetried = () => {
			const convert = vi.mocked( convertToolMessages, true ).default as Mock;
			const { retriedToolCallIds } = convert.mock.calls.at( -1 )![ 0 ] as {
				retriedToolCallIds?: ReadonlySet< string >;
			};
			return retriedToolCallIds?.has( 'tool-call-1' ) === true;
		};

		beforeEach( () => {
			mockUseAgentChat.mockReturnValue(
				agentChatReturn( { messages: [ userMessage, noChangeOutcome ] } )
			);
		} );

		it( 'hides the summary the server retried', async () => {
			mockAgentConfig = { agentId: 'wp-orchestrator', sessionId: 'session-a' };
			render( chat() );
			expect( isToolCallRetried() ).toBe( false );

			await act( async () => {
				await mockAgentChatConfig?.onTaskUpdate?.( retryUpdate );
			} );

			expect( isToolCallRetried() ).toBe( true );
		} );

		it( 'forgets retries when the conversation changes', async () => {
			mockAgentConfig = { agentId: 'wp-orchestrator', sessionId: 'session-a' };
			const view = render( chat() );

			await act( async () => {
				await mockAgentChatConfig?.onTaskUpdate?.( retryUpdate );
			} );
			mockAgentConfig = { agentId: 'wp-orchestrator', sessionId: 'session-b' };
			view.rerender( chat() );

			expect( isToolCallRetried() ).toBe( false );
		} );

		it( 'keeps retries when a fresh session is promoted', async () => {
			mockAgentConfig = { agentId: 'wp-orchestrator', sessionId: '' };
			mockTabSessionId = '';
			const view = render( chat() );

			await act( async () => {
				await mockAgentChatConfig?.onTaskUpdate?.( retryUpdate );
			} );
			mockAgentConfig = { agentId: 'wp-orchestrator', sessionId: 'server-session' };
			view.rerender( chat() );

			expect( isToolCallRetried() ).toBe( true );
		} );

		it( 'ignores a retry from a previous conversation’s stream', async () => {
			mockAgentConfig = { agentId: 'wp-orchestrator', sessionId: 'session-a' };
			const view = render( chat() );
			const onTaskUpdateBeforeSwitch = mockAgentChatConfig?.onTaskUpdate;

			mockAgentConfig = { agentId: 'wp-orchestrator', sessionId: 'session-b' };
			view.rerender( chat() );
			await act( async () => {
				await onTaskUpdateBeforeSwitch?.( retryUpdate );
			} );

			expect( isToolCallRetried() ).toBe( false );
		} );
	} );

	it( 'drops in-flight streamed checkpoints when the tab session scope changes', async () => {
		mockAgentConfig = { agentId: 'wp-orchestrator', sessionId: '' };
		mockTabSessionId = '';
		mockCheckpointActions();
		const view = render( chat() );
		const onTaskUpdateBeforeScopeChange = mockAgentChatConfig?.onTaskUpdate;

		await act( async () => {
			await onTaskUpdateBeforeScopeChange?.(
				createWorkingCheckpointUpdate(
					'task-started-before-scope-change',
					createJetpackCheckpointResult( 'checkpoint-started-before-scope-change' )
				)
			);
		} );

		mockSiteKey = 'site-2';
		mockCurrentUserId = 2;
		view.rerender( chat() );

		await act( async () => {
			await onTaskUpdateBeforeScopeChange?.(
				createCompletedCheckpointUpdate(
					'task-started-before-scope-change',
					'agent-started-before-scope-change'
				)
			);
		} );

		const finalMessage = {
			id: 'agent-started-before-scope-change',
			role: 'agent' as const,
			content: [ { type: 'text' as const, text: 'The paragraph has been updated.' } ],
			timestamp: 2,
			archived: false,
			showIcon: true,
		};
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, finalMessage ] } )
		);
		view.rerender( chat() );

		expect( getDisplayedCheckpointAction( finalMessage.id ) ).toBeUndefined();
	} );

	it( 'keeps streamed checkpoint actions through final prose and remounts', async () => {
		mockCheckpointActions();
		const view = render( chat() );
		const checkpointResult = JSON.stringify( {
			tool_id: 'big_sky__apply_block_edits',
			tool_call_id: 'tool-call-streamed',
			data: {
				result: {
					success: true,
					outcome: 'updated',
					changeType: 'text-content',
				},
			},
		} );
		await act( async () => {
			await mockAgentChatConfig?.onTaskUpdate?.( {
				id: 'task-streamed',
				status: { state: 'working' },
				text: checkpointResult,
				final: false,
				kind: 'status',
			} );
			await mockAgentChatConfig?.onTaskUpdate?.( {
				id: 'task-streamed',
				status: {
					state: 'completed',
					message: { messageId: 'agent-final', role: 'agent', kind: 'message', parts: [] },
				},
				text: 'The paragraph has been updated.',
				final: true,
				kind: 'status',
			} );
		} );

		const finalMessage = {
			id: 'agent-final',
			role: 'agent' as const,
			content: [ { type: 'text' as const, text: 'The paragraph has been updated.' } ],
			timestamp: 1,
			archived: false,
			showIcon: true,
		};
		mockUseAgentChat.mockReturnValue( agentChatReturn( { messages: [ finalMessage ] } ) );
		view.rerender( chat() );

		const messages = mockAgentChat.mock.calls.at( -1 )![ 0 ].messages as Array< {
			id: string;
			actions?: Array< { id: string; label: string } >;
		} >;
		expect( messages[ 0 ].actions ).toEqual( [
			expect.objectContaining( { id: 'checkpoint', label: 'Updated and Undo' } ),
		] );
		expect( getDisplayedMessage( finalMessage.id ).disabled ).toBeUndefined();
		view.unmount();

		const remountedView = render( chat() );
		const remountedMessages = mockAgentChat.mock.calls.at( -1 )![ 0 ].messages as Array< {
			actions?: Array< { id: string; label: string } >;
		} >;
		expect( remountedMessages[ 0 ].actions ).toEqual( [
			expect.objectContaining( { id: 'checkpoint', label: 'Updated and Undo' } ),
		] );

		const regenerateConfig = mockUseRegenerateAction.mock.calls.at( -1 )![ 0 ] as {
			getRegenerateHandler?: ( message: unknown ) => ( () => Promise< void > ) | null | undefined;
		};
		await act( async () => {
			await regenerateConfig.getRegenerateHandler?.( finalMessage )?.();
		} );
		remountedView.rerender( chat() );

		const restoredMessages = mockAgentChat.mock.calls.at( -1 )![ 0 ].messages as Array< {
			actions?: Array< { id: string; label: string } >;
		} >;
		expect( restoredMessages[ 0 ].actions ).toEqual( [
			expect.objectContaining( { id: 'checkpoint', label: 'Updated and Undo' } ),
		] );

		let resolveRegenerate!: () => void;
		const regeneration = new Promise< void >( ( resolve ) => {
			resolveRegenerate = resolve;
		} );
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( {
				messages: [ finalMessage ],
				getRegenerateHandler: vi.fn( () => () => regeneration ),
			} )
		);
		remountedView.rerender( chat() );
		const successfulRegenerateConfig = mockUseRegenerateAction.mock.calls.at( -1 )![ 0 ] as {
			getRegenerateHandler?: ( message: unknown ) => ( () => Promise< void > ) | null | undefined;
		};
		await act( async () => {
			const regenerate = successfulRegenerateConfig.getRegenerateHandler?.( finalMessage )?.();
			await mockAgentChatConfig?.onTaskUpdate?.( {
				id: 'task-regenerated',
				status: {
					state: 'completed',
					message: { messageId: 'agent-final', role: 'agent', kind: 'message', parts: [] },
				},
				text: 'No edit was made.',
				final: true,
				kind: 'status',
			} );
			resolveRegenerate();
			await regenerate;
		} );
		remountedView.rerender( chat() );

		const regeneratedMessages = mockAgentChat.mock.calls.at( -1 )![ 0 ].messages as Array< {
			actions?: Array< { id: string } >;
		} >;
		expect( regeneratedMessages[ 0 ].actions ).not.toEqual(
			expect.arrayContaining( [ expect.objectContaining( { id: 'checkpoint' } ) ] )
		);
	} );

	describe( 'block-edit checkpoints from tool results', () => {
		const taskId = 'task-later-turn';
		const earlierEdit = createCheckpointMessage( 'agent-earlier-edit', 'tool-call-earlier-edit' );
		const laterUserMessage = {
			id: 'user-later-turn',
			role: 'user',
			content: [ { type: 'text', text: 'Make another change' } ],
			timestamp: 2,
		};
		const initialMessages = [ userMessage, earlierEdit, laterUserMessage ];

		// Streams a later turn that ends in a final message, then returns that message's
		// checkpoint action. Streamed checkpoints outlive a render, so each test needs
		// its own final message id.
		const getFinalCheckpointAction = async ( finalMessageId: string, updates: TaskUpdate[] ) => {
			mockCheckpointActions();
			mockUseAgentChat.mockReturnValue( agentChatReturn( { messages: initialMessages } ) );
			const view = render( chat() );

			await act( async () => {
				for ( const update of updates ) {
					await mockAgentChatConfig?.onTaskUpdate?.( update );
				}

				await mockAgentChatConfig?.onTaskUpdate?.(
					createCompletedCheckpointUpdate( taskId, finalMessageId )
				);
			} );

			const finalMessage = {
				id: finalMessageId,
				role: 'agent' as const,
				content: [ { type: 'text' as const, text: 'All done.' } ],
				timestamp: 3,
				archived: false,
				showIcon: true,
			};
			mockUseAgentChat.mockReturnValue(
				agentChatReturn( { messages: [ ...initialMessages, finalMessage ] } )
			);
			view.rerender( chat() );

			return getDisplayedCheckpointAction( finalMessageId );
		};

		it( 'binds a block edit whose tool call arrives in a continuation update', async () => {
			const action = await getFinalCheckpointAction( 'agent-continuation-final', [
				createTaskMessageUpdate( taskId, 'working', 'agent', [
					createToolCallPart( 'tool-call-current-edit' ),
				] ),
				createTaskMessageUpdate( taskId, 'working', 'agent', [
					createBlockEditResultPart( 'tool-call-current-edit' ),
				] ),
			] );

			expect( action ).toEqual( expect.objectContaining( { label: 'Updated and Undo' } ) );
		} );

		it( 'ignores an earlier block edit the echo replays in a turn without one', async () => {
			const action = await getFinalCheckpointAction( 'agent-picker-final', [
				createTaskMessageUpdate( taskId, 'input-required', 'agent', [
					createToolCallPart( 'tool-call-picker', 'big_sky__show_component' ),
				] ),
				createTaskMessageUpdate( taskId, 'working', 'user', [
					createToolCallPart( 'tool-call-earlier-edit' ),
					createBlockEditResultPart( 'tool-call-earlier-edit' ),
				] ),
			] );

			expect( action ).toBeUndefined();
		} );

		it( 'binds the latest of several block edits in one turn', async () => {
			// Binding the first edit would hide the action.
			mockInvalidatedCheckpointIds.add( 'tool-call-first-edit' );

			const action = await getFinalCheckpointAction( 'agent-latest-edit-final', [
				createTaskMessageUpdate( taskId, 'input-required', 'agent', [
					createToolCallPart( 'tool-call-first-edit' ),
					createToolCallPart( 'tool-call-second-edit' ),
				] ),
				createTaskMessageUpdate( taskId, 'working', 'user', [
					createBlockEditResultPart( 'tool-call-first-edit' ),
					createBlockEditResultPart( 'tool-call-second-edit' ),
				] ),
			] );

			expect( action ).toEqual( expect.objectContaining( { label: 'Updated and Undo' } ) );
		} );
	} );

	it( 'enables regenerate when a provider opts in', () => {
		render( chat( { capabilities: { supportsRegenerateAction: true } } ) );

		expect( mockUseRegenerateAction ).toHaveBeenCalledWith(
			expect.objectContaining( { enabled: true } )
		);
	} );

	it( 'disables stale regenerate actions on older agent messages before render', () => {
		const onRegenerate = vi.fn();
		// Mirror production: the getter enables regenerate only on the latest
		// agent message and disables it on older ones.
		mockUseRegenerateAction.mockReturnValue(
			( message: { role: string }, options: { isLatestAgentMessage: boolean } ) =>
				message.role === 'agent'
					? [
							{
								id: 'regenerate',
								label: 'Regenerate',
								onClick: onRegenerate,
								disabled: ! options.isLatestAgentMessage,
							},
						]
					: []
		);
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( {
				messages: [
					{
						id: 'agent-1',
						role: 'agent',
						content: [ { type: 'text', text: 'First response' } ],
						timestamp: 1,
						archived: false,
						showIcon: true,
					},
					{
						id: 'agent-2',
						role: 'agent',
						content: [ { type: 'text', text: 'Second response' } ],
						timestamp: 2,
						archived: false,
						showIcon: true,
					},
				],
			} )
		);

		render( chat( { capabilities: { supportsRegenerateAction: true } } ) );

		const messages = mockAgentChat.mock.calls[ 0 ][ 0 ].messages as Array< {
			actions: Array< { id: string; disabled?: boolean } >;
		} >;

		expect( messages[ 0 ].actions[ 0 ] ).toEqual(
			expect.objectContaining( {
				id: 'regenerate',
				disabled: true,
			} )
		);
		expect( messages[ 1 ].actions[ 0 ] ).toEqual(
			expect.objectContaining( {
				id: 'regenerate',
				disabled: false,
			} )
		);
	} );

	it( 'keeps response actions on the raw streaming state while images upload', () => {
		renderWithImageUpload( createImageUpload( { isUploadingImages: true } ) );

		expect( mockAgentChat.mock.calls[ 0 ][ 0 ] ).toEqual(
			expect.objectContaining( { isProcessing: true, isStreaming: false } )
		);
	} );

	it( 'tells the regenerate getter which message is latest', () => {
		const getRegenerateActions = vi.fn( () => [] );
		mockUseRegenerateAction.mockReturnValue( getRegenerateActions );
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( {
				messages: [
					{
						id: 'agent-1',
						role: 'agent',
						content: [ { type: 'text', text: 'First response' } ],
						timestamp: 1,
						archived: false,
						showIcon: true,
					},
					{
						id: 'agent-2',
						role: 'agent',
						content: [ { type: 'text', text: 'Streaming response' } ],
						timestamp: 2,
						archived: false,
						showIcon: true,
					},
				],
				isProcessing: true,
			} )
		);

		render( chat( { capabilities: { supportsRegenerateAction: true } } ) );

		expect( getRegenerateActions ).toHaveBeenCalledWith(
			expect.objectContaining( { id: 'agent-1' } ),
			{ isLatestAgentMessage: false }
		);
		expect( getRegenerateActions ).toHaveBeenCalledWith(
			expect.objectContaining( { id: 'agent-2' } ),
			{ isLatestAgentMessage: true }
		);
	} );

	it( 'does not stack retained show-component messages across repeated regenerations', () => {
		// The picker's identity — tool_call_id|type|summary — is stable across
		// regenerations even though each regenerated turn gets a fresh message id.
		// Steady state: the title picker is showing.
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, showComponentMessage( 'agent-1' ) ] } )
		);
		const { rerender } = render( chat() );

		// Regenerate: the picker briefly disappears while the new turn streams.
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage ], isProcessing: true } )
		);
		rerender( chat() );

		// New picker arrives — same identity, fresh agent message id.
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, showComponentMessage( 'agent-2' ) ] } )
		);
		rerender( chat() );

		// Regenerate again: the picker disappears once more while streaming.
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage ], isProcessing: true } )
		);
		rerender( chat() );

		expect( countShowComponentMessages() ).toBe( 1 );
	} );

	it( 'does not retain the live show-component message when the history is replaced', () => {
		// The same picker serializes differently live (no tool_call_id) and in
		// loaded history (with tool_call_id), so their identities never match.
		// A history that shares no message IDs, such as another chat's, replaces
		// this one; that swap must not resurrect the live copy as a retained duplicate.
		const livePicker = showComponentMessage(
			'agent-live',
			JSON.stringify( {
				tool_id: 'big_sky__show_component',
				data: { type: 'titlePicker', summary: 'Optimize title' },
			} )
		);

		// Seeded from storage: the live-form picker is showing.
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, livePicker ] } )
		);
		const { rerender } = render( chat() );

		// The whole history is replaced, user message included.
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( {
				messages: [ { ...userMessage, id: 'user-loaded' }, showComponentMessage( 'agent-loaded' ) ],
			} )
		);
		rerender( chat() );

		expect( countShowComponentMessages() ).toBe( 1 );
	} );

	it( 'does not retain the live show-component message when a history load keeps message IDs', () => {
		// Loaded messages keep their IDs, so only the history load marks the replacement.
		const livePicker = showComponentMessage(
			'agent-live',
			JSON.stringify( {
				tool_id: 'big_sky__show_component',
				data: { type: 'titlePicker', summary: 'Optimize title' },
			} )
		);
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, livePicker ] } )
		);
		const { rerender } = render( chat() );

		act( () => {
			mockConversationConfig?.onSuccess?.( [], 'history-session' );
		} );

		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, showComponentMessage( 'agent-loaded' ) ] } )
		);
		rerender( chat() );

		expect( countShowComponentMessages() ).toBe( 1 );
	} );

	it( 'keeps retaining the live show-component message when a fetch mid-turn keeps the live history', () => {
		// A fetch during a turn doesn't load the transcript, so it mustn't reset retention.
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, showComponentMessage( 'agent-live' ) ] } )
		);
		const { rerender } = render( chat() );

		act( () => {
			mockConversationConfig?.onSuccess?.( [], 'history-session', true );
		} );

		// The stream drops the picker for a moment.
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage ], isProcessing: true } )
		);
		rerender( chat() );

		expect( countShowComponentMessages() ).toBe( 1 );
	} );

	it( 'hides the previous component while a regeneration is processing', async () => {
		// Steady state: the picker is showing for the completed turn.
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, showComponentMessage( 'agent-1' ) ] } )
		);
		const { rerender } = render( chat() );

		// Click regenerate: invoke the wrapped handler the component hands to the
		// regenerate-action hook.
		const config = mockUseRegenerateAction.mock.calls.at( -1 )![ 0 ] as {
			getRegenerateHandler?: ( message: unknown ) => ( () => Promise< void > ) | null | undefined;
		};
		const wrappedHandler = config.getRegenerateHandler?.( showComponentMessage( 'agent-1' ) );
		await act( async () => {
			await wrappedHandler?.();
		} );

		// agenttic rewinds the turn and streams the new response; the old picker is
		// gone from the live messages while it processes.
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage ], isProcessing: true } )
		);
		rerender( chat() );

		expect( countShowComponentMessages() ).toBe( 0 );
	} );

	it( 'restores component retention after a regeneration finishes', async () => {
		// Steady state, then a full regeneration cycle.
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, showComponentMessage( 'agent-1' ) ] } )
		);
		const { rerender } = render( chat() );

		const config = mockUseRegenerateAction.mock.calls.at( -1 )![ 0 ] as {
			getRegenerateHandler?: ( message: unknown ) => ( () => Promise< void > ) | null | undefined;
		};
		const wrappedHandler = config.getRegenerateHandler?.( showComponentMessage( 'agent-1' ) );
		await act( async () => {
			await wrappedHandler?.();
		} );

		// Regeneration streams, then settles with the fresh component.
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage ], isProcessing: true } )
		);
		rerender( chat() );
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage, showComponentMessage( 'agent-2' ) ] } )
		);
		rerender( chat() );

		// A later turn (not a regeneration) transiently drops the component —
		// retention should cover it again now the regeneration has settled.
		mockUseAgentChat.mockReturnValue(
			agentChatReturn( { messages: [ userMessage ], isProcessing: true } )
		);
		rerender( chat() );

		expect( countShowComponentMessages() ).toBe( 1 );
	} );

	describe( 'editor canvas binding', () => {
		const ABOUT_PAGE = { id: 4, type: 'page', title: 'About' };
		const CONTACT_PAGE = { id: 9, type: 'page', title: 'Contact' };

		// The canvas moving, as the editor store does it: change what the store
		// reports, then notify its subscribers. That is the whole signal — there is
		// no host event to dispatch.
		const openPage = ( post: typeof ABOUT_PAGE | null ) => {
			act( () => {
				mockOpenPost = post;
				mockDataStoreSubscribers.forEach( ( notify ) => notify() );
			} );
		};

		beforeEach( () => {
			// The binding is module-level state, so each test has to start from the
			// unbound, unblocked position a fresh page load would give it.
			startNewUserRequest();
			mockOpenPost = ABOUT_PAGE;
		} );

		it( 'aborts and blocks the request when the canvas moves mid-request', () => {
			mockUseAgentChat.mockReturnValue( agentChatReturn( { isProcessing: true } ) );
			const { abortCurrentRequest } = mockUseAgentChat();

			render( chat() );
			// The canvas the model was looking at when it decided what to do.
			bindToOpenCanvas();

			openPage( CONTACT_PAGE );

			expect( abortCurrentRequest ).toHaveBeenCalledTimes( 1 );
			// Blocked as well as aborted, and carrying the pages it was blocked for:
			// a tool call already in flight when the abort loses the race must still
			// be refused, naming the page it was meant for.
			expect( getBlockingMove() ).toEqual( { from: 'About', to: 'Contact' } );
		} );

		it( 'explains the cancellation in the thread, without starting another request', () => {
			// An aborted turn otherwise stops mid-sentence and reads as a failure.
			mockUseAgentChat.mockReturnValue( agentChatReturn( { isProcessing: true } ) );
			const { addMessage } = mockUseAgentChat();

			render( chat() );
			bindToOpenCanvas();

			openPage( CONTACT_PAGE );

			expect( addMessage ).toHaveBeenCalledTimes( 1 );

			const message = addMessage.mock.calls[ 0 ][ 0 ];
			expect( message.id ).toContain( 'canvas-move-abort-' );
			expect( message.role ).toBe( 'agent' );
			// Worded for both shapes of move — landing on another page and leaving the
			// editor altogether both reach this message.
			expect( message.content[ 0 ].text ).toContain( 'navigated away' );
			// `addMessage` only touches the UI list. Anything that dispatched to the
			// agent would restart the request the abort just stopped.
			expect( mockUseAgentChat().onSubmit ).not.toHaveBeenCalled();
		} );

		describe( 'telling the agent about the cancellation', () => {
			const request = { role: 'user', messageId: 'request', parts: [] };
			const toolResult = { role: 'agent', messageId: 'tool-result', parts: [] };

			const renderChat = () => {
				mockConversationHistory = [ request ];
				const { rerender } = render( chat() );
				bindToOpenCanvas();

				return ( isProcessing: boolean ) => {
					mockUseAgentChat.mockReturnValue( agentChatReturn( { isProcessing } ) );
					rerender( chat() );

					return mockUseAgentChat();
				};
			};

			const stopRequest = () => {
				const setProcessing = renderChat();
				const { addMessage } = setProcessing( true );
				openPage( CONTACT_PAGE );

				return { setProcessing, shown: addMessage.mock.calls[ 0 ][ 0 ] };
			};

			it( 'waits for the turn to end, after a running tool writes its result', () => {
				const { setProcessing, shown } = stopRequest();
				expect( mockReplaceMessages ).not.toHaveBeenCalled();

				mockConversationHistory = [ request, toolResult ];
				setProcessing( false );

				// Under the shown message's id, or the thread would show it twice.
				expect( mockReplaceMessages ).toHaveBeenCalledExactlyOnceWith( 'wp-orchestrator', [
					request,
					toolResult,
					expect.objectContaining( {
						role: 'agent',
						messageId: shown.id,
						parts: shown.content,
						metadata: { timestamp: shown.timestamp },
					} ),
				] );
			} );

			it( 'waits for the turn to end when the request is stopped as it starts', () => {
				const setProcessing = renderChat();
				openPage( CONTACT_PAGE );

				setProcessing( true );
				expect( mockReplaceMessages ).not.toHaveBeenCalled();

				setProcessing( false );
				expect( mockReplaceMessages ).toHaveBeenCalledTimes( 1 );
			} );

			it( 'tells the agent once', () => {
				const { setProcessing } = stopRequest();
				setProcessing( false );

				startNewUserRequest();
				setProcessing( true );
				setProcessing( false );

				expect( mockReplaceMessages ).toHaveBeenCalledTimes( 1 );
			} );

			it( 'leaves the history of another session alone', () => {
				const { setProcessing } = stopRequest();

				mockConversationHistory = [ { ...request, messageId: 'another-session' } ];
				setProcessing( false );

				expect( mockReplaceMessages ).not.toHaveBeenCalled();
			} );

			it( 'does nothing when the agent is gone', () => {
				const { setProcessing } = stopRequest();

				mockManagerHasAgent = false;
				setProcessing( false );

				expect( mockReplaceMessages ).not.toHaveBeenCalled();
			} );

			it( 'leaves a request nothing stopped alone', () => {
				const setProcessing = renderChat();

				setProcessing( true );
				setProcessing( false );

				expect( mockReplaceMessages ).not.toHaveBeenCalled();
			} );
		} );

		it( 'leaves the request running while the canvas has not moved', () => {
			mockUseAgentChat.mockReturnValue( agentChatReturn( { isProcessing: true } ) );
			const { abortCurrentRequest, addMessage } = mockUseAgentChat();

			render( chat() );
			bindToOpenCanvas();

			// Editor churn that does not move the canvas — a block selection, a
			// keystroke — must not read as a move.
			mockSelectedBlockType = 'core/heading';
			openPage( ABOUT_PAGE );

			expect( abortCurrentRequest ).not.toHaveBeenCalled();
			expect( addMessage ).not.toHaveBeenCalled();
			expect( getBlockingMove() ).toBeNull();
		} );

		it( 'does not abort on a title edit', () => {
			// The title is part of what a refusal names, but editing it does not move
			// the canvas — keying off it would abort on every keystroke in the title.
			mockUseAgentChat.mockReturnValue( agentChatReturn( { isProcessing: true } ) );
			const { abortCurrentRequest } = mockUseAgentChat();

			render( chat() );
			bindToOpenCanvas();

			openPage( { ...ABOUT_PAGE, title: 'About us' } );

			expect( abortCurrentRequest ).not.toHaveBeenCalled();
		} );

		it( 'does not abort when no request is running', () => {
			mockUseAgentChat.mockReturnValue( agentChatReturn( { isProcessing: false } ) );
			const { abortCurrentRequest } = mockUseAgentChat();

			render( chat() );
			bindToOpenCanvas();

			openPage( CONTACT_PAGE );

			expect( abortCurrentRequest ).not.toHaveBeenCalled();
		} );

		it( 'aborts when the canvas goes away entirely', () => {
			// Leaving the editor is as much a reason to stop as landing on another
			// page — more so, because the write abilities poll for a canvas to appear,
			// so a request left running against nothing retries until the turn dies.
			mockUseAgentChat.mockReturnValue( agentChatReturn( { isProcessing: true } ) );
			const { abortCurrentRequest } = mockUseAgentChat();

			render( chat() );
			bindToOpenCanvas();

			openPage( null );

			expect( abortCurrentRequest ).toHaveBeenCalledTimes( 1 );
			expect( getBlockingMove() ).toEqual( { from: 'About', to: null } );
		} );

		it( 'does not abort an agent whose turns cannot write to the canvas', () => {
			// A support chat runs in this same dock, including inside the editor. Its
			// turns never call a canvas ability, so stopping one because the user
			// browsed to another page loses the answer for nothing — and tells them it
			// was stopped "before it changed the wrong one", which it never would have.
			mockAgentConfig = { agentId: 'wpcom-workflow-support_chat' };
			mockUseAgentChat.mockReturnValue( agentChatReturn( { isProcessing: true } ) );
			const { abortCurrentRequest, addMessage } = mockUseAgentChat();

			render( chat() );
			bindToOpenCanvas();

			openPage( CONTACT_PAGE );

			expect( abortCurrentRequest ).not.toHaveBeenCalled();
			expect( addMessage ).not.toHaveBeenCalled();
		} );

		it( 'never aborts on a surface with no editor', () => {
			// The same dock serves support guides, Reader and the editor, so this
			// effect runs everywhere AM runs. On a surface with no `core/editor` — a
			// help or settings context — nothing ever binds, so route changes there
			// cannot abort anything however far the user or the agent navigates.
			mockOpenPost = null;
			mockUseAgentChat.mockReturnValue( agentChatReturn( { isProcessing: true } ) );
			const { abortCurrentRequest } = mockUseAgentChat();

			render( chat() );

			openPage( CONTACT_PAGE );
			openPage( null );

			expect( abortCurrentRequest ).not.toHaveBeenCalled();
		} );

		it( 'does not abort while the agent is moving the canvas itself', () => {
			// A canvas-moving ability drops the binding before it runs when its
			// destination is not a page the binding can follow — `wp-admin/navigate`,
			// or `editor-navigate` opening the pages list — so the unmount and remount
			// it causes are not read as the user walking away. Without this the agent's
			// own navigation would abort the agent's own request.
			mockUseAgentChat.mockReturnValue( agentChatReturn( { isProcessing: true } ) );
			const { abortCurrentRequest } = mockUseAgentChat();

			render( chat() );
			bindToOpenCanvas();
			clearCanvasBinding();

			openPage( null );
			openPage( CONTACT_PAGE );

			expect( abortCurrentRequest ).not.toHaveBeenCalled();
		} );

		it( 'does not abort when the agent opens a page it just had created', () => {
			// The reported failure, end to end: `add-page` creates the page on the
			// server and hands the client an `editor-navigate` call. That result is
			// an outgoing message, so it rebinds — but the new page is not in the
			// store yet, so the editor still reports the old one. Binding ahead to
			// the destination is what stops the arrival killing the turn.
			mockUseAgentChat.mockReturnValue( agentChatReturn( { isProcessing: true } ) );
			const { abortCurrentRequest, addMessage } = mockUseAgentChat();

			render( chat() );
			bindToOpenCanvas();

			// The guard, seeing `editor-navigate` bound for `/page/9`.
			bindToNavigationTarget( 'page:9' );
			// The navigate tool result, sent while the editor still shows About.
			bindToOpenCanvas();

			openPage( CONTACT_PAGE );

			expect( abortCurrentRequest ).not.toHaveBeenCalled();
			expect( addMessage ).not.toHaveBeenCalled();
		} );

		it( 'still aborts when the user leaves a page the agent navigated to', () => {
			// The destination binding must hand back to the ordinary rules on arrival,
			// or one agent navigation would disarm the guard for the rest of the turn.
			mockUseAgentChat.mockReturnValue( agentChatReturn( { isProcessing: true } ) );
			const { abortCurrentRequest } = mockUseAgentChat();

			render( chat() );
			bindToOpenCanvas();

			bindToNavigationTarget( 'page:9' );
			openPage( CONTACT_PAGE );
			bindToOpenCanvas();

			openPage( ABOUT_PAGE );

			expect( abortCurrentRequest ).toHaveBeenCalledTimes( 1 );
			expect( getBlockingMove() ).toEqual( { from: 'Contact', to: 'About' } );
		} );

		it( 'does not abort when the agent leaves the page it is deleting', () => {
			// `edit-entity-record` routes the editor off the page on screen before
			// deleting it, through the navigate callback rather than the ability — so
			// it hands the binding over itself, or its own move reads as the user
			// leaving and aborts the turn that asked for the delete.
			mockUseAgentChat.mockReturnValue( agentChatReturn( { isProcessing: true } ) );
			const { abortCurrentRequest, addMessage } = mockUseAgentChat();

			render( chat() );
			bindToOpenCanvas();

			// Leaving About for the front page, Contact.
			bindToEditorPath( '/page/9' );
			openPage( CONTACT_PAGE );
			// The delete's tool result, sent from the front page.
			bindToOpenCanvas();

			expect( abortCurrentRequest ).not.toHaveBeenCalled();
			expect( addMessage ).not.toHaveBeenCalled();

			// The user leaving afterwards is still caught.
			openPage( ABOUT_PAGE );

			expect( abortCurrentRequest ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'does not abort when the agent leaves for the pages list before deleting', () => {
			mockUseAgentChat.mockReturnValue( agentChatReturn( { isProcessing: true } ) );
			const { abortCurrentRequest, addMessage } = mockUseAgentChat();

			render( chat() );
			bindToOpenCanvas();

			bindToEditorPath( 'all-pages' );
			openPage( null );

			expect( abortCurrentRequest ).not.toHaveBeenCalled();
			expect( addMessage ).not.toHaveBeenCalled();
		} );

		it( 'does not abort a new message sent after navigating between turns', async () => {
			// The main hazard `startNewUserRequest()` closes, and it is not about the
			// block: turn one binds to About, the user moves to Contact with nothing
			// running (so no abort), then sends a new message. The new turn flips
			// `isProcessing` before its outbound message rebinds, so turn one's
			// binding reads as a move and aborts the message the user just sent.
			mockUseAgentChat.mockReturnValue( agentChatReturn( { isProcessing: false } ) );
			const { rerender } = render( chat() );
			bindToOpenCanvas();

			openPage( CONTACT_PAGE );

			await act( async () => {
				fireEvent.click( screen.getByText( 'Submit message' ) );
			} );

			const processingTurn = agentChatReturn( { isProcessing: true } );
			mockUseAgentChat.mockReturnValue( processingTurn );
			rerender( chat() );

			expect( processingTurn.abortCurrentRequest ).not.toHaveBeenCalled();
			expect( processingTurn.addMessage ).not.toHaveBeenCalled();
		} );

		it( 'lifts the block when the composer submits the next message', async () => {
			// The rebind has to sit on the callback the composer is wired to. One
			// canvas-move abort would otherwise latch the block for the rest of the
			// page session, refusing every canvas write until a reload.
			const { onSubmit } = mockUseAgentChat();

			render( chat() );
			bindToOpenCanvas();
			mockOpenPost = CONTACT_PAGE;
			blockCurrentRequest();
			expect( getBlockingMove() ).not.toBeNull();

			await act( async () => {
				fireEvent.click( screen.getByText( 'Submit message' ) );
			} );

			expect( onSubmit ).toHaveBeenCalledWith( 'Describe these images' );
			expect( getBlockingMove() ).toBeNull();
		} );

		it( 'lifts the block when the turn is regenerated', async () => {
			// A regeneration is a fresh dispatch that rebinds on its own outbound
			// message, so it is a new request for the binding too. It goes through
			// agenttic's own handler rather than the composer, so without this the
			// block would survive into a request it has nothing to do with.
			render( chat() );
			bindToOpenCanvas();
			mockOpenPost = CONTACT_PAGE;
			blockCurrentRequest();
			expect( getBlockingMove() ).not.toBeNull();

			const config = mockUseRegenerateAction.mock.calls.at( -1 )![ 0 ] as {
				getRegenerateHandler?: ( message: unknown ) => ( () => Promise< void > ) | null | undefined;
			};
			const wrappedHandler = config.getRegenerateHandler?.( showComponentMessage( 'agent-1' ) );
			await act( async () => {
				await wrappedHandler?.();
			} );

			expect( getBlockingMove() ).toBeNull();
		} );
	} );

	describe( 'waiting for a reply after a page change', () => {
		it( 'shows the wait in the notice slot without locking the composer', () => {
			const notice = { message: 'Waiting for the reply…' };
			mockUseConversation.mockReturnValue( { isLoading: false, notice } );

			render( chat() );

			const props = mockAgentChat.mock.calls.at( -1 )![ 0 ] as {
				notice?: unknown;
				isProcessing?: boolean;
			};
			expect( props.notice ).toEqual( notice );
			expect( props.isProcessing ).toBe( false );
			expect( mockConversationConfig?.waitForReply ).toBe( true );
		} );

		it( 'shows the confirmation over the reply notice and below the credits warning', () => {
			const creditsNotice = { message: '6k credits left.', dismissible: true };
			const replyNotice = { message: 'Waiting for the reply…' };
			const topUpConfirmationNotice = { message: '100,000 credits added' };
			const noticeProp = () =>
				( mockAgentChat.mock.calls.at( -1 )![ 0 ] as { notice?: unknown } ).notice;
			mockTopUpConfirmationNotice.mockReturnValue( topUpConfirmationNotice );
			mockCreditsNotice.mockReturnValue( creditsNotice );
			mockUseConversation.mockReturnValue( { isLoading: false, notice: replyNotice } );
			const { rerender } = render( chat() );

			expect( noticeProp() ).toBe( creditsNotice );

			mockCreditsNotice.mockReturnValue( undefined );
			rerender( chat() );

			expect( noticeProp() ).toBe( topUpConfirmationNotice );

			mockTopUpConfirmationNotice.mockReturnValue( undefined );
			rerender( chat() );

			expect( noticeProp() ).toBe( replyNotice );
		} );

		it( 'announces the confirmation only while the composer shows it', () => {
			const announcement = () => screen.getByRole( 'status' ).textContent;
			mockTopUpConfirmationNotice.mockReturnValue( { message: '100,000 credits added' } );
			mockCreditsNotice.mockReturnValue( { message: '6k credits left.' } );
			const { rerender } = render( chat( { isOpen: false } ) );

			expect( announcement() ).toBe( '' );

			rerender( chat() );
			expect( announcement() ).toBe( '' );

			mockCreditsNotice.mockReturnValue( undefined );
			rerender( chat( { isOpen: false } ) );
			expect( announcement() ).toBe( '' );

			rerender( chat() );
			expect( announcement() ).toBe( '100,000 credits added' );
		} );

		it( 'does not wait while a turn runs in this tab', () => {
			mockUseAgentChat.mockReturnValue( agentChatReturn( { isProcessing: true } ) );

			render( chat() );

			expect( mockConversationConfig?.waitForReply ).toBe( false );
		} );

		it( 'resends a refused question through the retry path on the credits-back Continue', async () => {
			const onSubmit = vi.fn().mockResolvedValue( undefined );
			const uploadImagesToWordPress = vi.fn();
			mockUseAgentChat.mockReturnValue( agentChatReturn( { onSubmit } ) );
			renderWithImageUpload(
				createImageUpload( { pendingImages: [ { id: 'p1' } ], uploadImagesToWordPress } )
			);

			await act( async () => {
				mockCreditsOnTryAgain?.( 'ship the sale banner' );
			} );

			expect( onSubmit ).toHaveBeenCalledWith( 'ship the sale banner' );
			expect( uploadImagesToWordPress ).not.toHaveBeenCalled();
		} );

		it( 'sends the edited draft instead on the credits-back Continue', async () => {
			const onSubmit = vi.fn().mockResolvedValue( undefined );
			mockUseAgentChat.mockReturnValue( agentChatReturn( { onSubmit } ) );
			render( chat() );
			fireEvent.click( screen.getByText( 'Type message' ) );

			await act( async () => {
				mockCreditsOnTryAgain?.( 'ship the sale banner' );
			} );

			expect( onSubmit ).toHaveBeenCalledWith( 'Describe these images' );
			expect( screen.getByTestId( 'input-value' ).textContent ).toBe( '' );
		} );

		it( 'sends a padded draft as typed on Continue, so the box clears', async () => {
			const onSubmit = vi.fn().mockResolvedValue( undefined );
			mockUseAgentChat.mockReturnValue( agentChatReturn( { onSubmit } ) );
			render( chat() );
			fireEvent.click( screen.getByText( 'Type padded message' ) );

			await act( async () => {
				mockCreditsOnTryAgain?.( 'ship the sale banner' );
			} );

			expect( onSubmit ).toHaveBeenCalledWith( 'Describe these images ' );
			expect( screen.getByTestId( 'input-value' ).textContent ).toBe( '' );
		} );

		it( 'retries through the normal send, leaving images staged for the draft', async () => {
			const onSubmit = vi.fn().mockResolvedValue( undefined );
			const uploadImagesToWordPress = vi.fn();
			mockUseAgentChat.mockReturnValue( agentChatReturn( { onSubmit } ) );
			renderWithImageUpload(
				createImageUpload( { pendingImages: [ { id: 'p1' } ], uploadImagesToWordPress } )
			);

			await act( async () => {
				mockConversationConfig?.onRetry?.( 'ship the sale banner' );
			} );

			expect( onSubmit ).toHaveBeenCalledWith( 'ship the sale banner' );
			expect( uploadImagesToWordPress ).not.toHaveBeenCalled();
		} );

		it( 'resumes a turn paused on browser tools through the chat send and reports the reply', async () => {
			// The old page's stored result, which the send drops before adding the reply:
			// the history ends no longer than it started.
			mockConversationHistory = [
				{ role: 'user', messageId: 'm-question', parts: [ { type: 'text', text: 'Top 5?' } ] },
				{ role: 'agent', messageId: 'm-result', parts: [ { type: 'data', data: {} } ] },
			];
			const onSubmit = vi.fn( async () => {
				mockConversationHistory = [
					mockConversationHistory[ 0 ],
					{
						role: 'agent',
						messageId: 'm-reply',
						parts: [ { type: 'text', text: 'Here are your top products.' } ],
					},
				];
			} );
			mockUseAgentChat.mockReturnValue( agentChatReturn( { onSubmit } ) );
			render( chat() );
			const toolResults = [ { toolCallId: 'call-top', toolId: 'top_products', result: {} } ];
			const turnToolCalls = [ { toolCallId: 'call-top', toolId: 'top_products', arguments: {} } ];

			let replied: boolean | undefined;
			await act( async () => {
				replied = await mockConversationConfig?.onResume?.( toolResults, turnToolCalls );
			} );

			expect( onSubmit ).toHaveBeenCalledWith( '', {
				type: 'tool_results',
				toolResults,
				turnToolCalls,
			} );
			expect( replied ).toBe( true );
		} );

		it( 'reports no reply when the resume lost to another page', async () => {
			const onSubmit = vi.fn().mockResolvedValue( undefined );
			mockUseAgentChat.mockReturnValue( agentChatReturn( { onSubmit } ) );
			render( chat() );

			let replied: boolean | undefined;
			await act( async () => {
				replied = await mockConversationConfig?.onResume?.( [], [] );
			} );

			expect( replied ).toBe( false );
		} );
	} );

	describe( 'Site Setup checklist', () => {
		afterEach( () => {
			mockUseSiteSetupChecklist.mockReturnValue( noSiteSetupChecklist );
		} );

		it( 'renders the checklist into the empty view of a new chat, which stays empty', () => {
			mockUseSiteSetupChecklist.mockReturnValue( { ...noSiteSetupChecklist, variant: 'empty' } );
			mockUseAgentChat.mockReturnValue( agentChatReturn() );
			const onHasMessagesChange = vi.fn();
			render( chat( { onHasMessagesChange } ) );

			const props = mockAgentChat.mock.calls.at( -1 )![ 0 ];
			expect( props.pinnedContent ).toBeNull();
			expect( ( props.emptyViewContent as { props: { variant: string } } ).props.variant ).toBe(
				'empty'
			);
			expect( onHasMessagesChange ).toHaveBeenLastCalledWith( false );
		} );

		it( 'keeps the chat loading while the list is read', () => {
			mockUseSiteSetupChecklist.mockReturnValue( { ...noSiteSetupChecklist, isLoading: true } );
			mockUseAgentChat.mockReturnValue( agentChatReturn() );
			render( chat( { emptyViewSuggestions: [ { id: 'a', label: 'A' } ] } ) );

			const props = mockAgentChat.mock.calls.at( -1 )![ 0 ];
			expect( props.isLoadingConversation ).toBe( true );
			expect( props.emptyViewSuggestions ).toEqual( [] );
		} );

		it( 'sends a task prompt with its prompt source, and the next message without', async () => {
			const onSubmit = vi.fn( async () => {} );
			mockUseAgentChat.mockReturnValue( agentChatReturn( { onSubmit } ) );
			render( chat() );
			const { onSubmit: submit } = mockAgentChat.mock.calls.at( -1 )![ 0 ];

			markNextPromptSource(
				{ source: 'site-setup-checklist', id: 'design' },
				'Help me with this task'
			);
			await act( async () => {
				await submit( 'Help me with this task' );
			} );
			await act( async () => {
				await submit( 'And now something else' );
			} );

			expect( onSubmit ).toHaveBeenNthCalledWith( 1, 'Help me with this task', {
				promptSource: { source: 'site-setup-checklist', id: 'design' },
			} );
			expect( onSubmit ).toHaveBeenNthCalledWith( 2, 'And now something else' );
		} );

		it( 'pins the checklist above the messages, inert while a turn runs', () => {
			mockUseSiteSetupChecklist.mockReturnValue( {
				...noSiteSetupChecklist,
				variant: 'pinned',
				focusHeaderOnMount: true,
			} );
			mockUseAgentChat.mockReturnValue(
				agentChatReturn( { messages: [ userMessage ], isProcessing: true } )
			);
			render( chat() );

			const props = mockAgentChat.mock.calls.at( -1 )![ 0 ];
			expect( props.emptyViewContent ).toBeNull();
			expect( ( props.pinnedContent as { props: Record< string, unknown > } ).props ).toMatchObject(
				{ variant: 'pinned', busy: true, focusHeaderOnMount: true }
			);
		} );
	} );

	describe( 'Agent introduction', () => {
		type WithInlineData = typeof window & { agentsManagerData?: unknown };

		beforeEach( () => {
			( window as WithInlineData ).agentsManagerData = {
				agentIntro: { heading: 'Meet the Agent', prompt: 'Introduce yourself.' },
			};
		} );

		afterEach( () => {
			delete ( window as WithInlineData ).agentsManagerData;
			mockUseSiteSetupChecklist.mockReturnValue( noSiteSetupChecklist );
		} );

		it( 'offers the introduction in a new chat, ahead of the checklist, and sends its prompt', async () => {
			mockUseSiteSetupChecklist.mockReturnValue( { ...noSiteSetupChecklist, variant: 'empty' } );
			const onSubmit = vi.fn();
			mockUseAgentChat.mockReturnValue( agentChatReturn( { onSubmit } ) );
			render( chat() );

			const props = mockAgentChat.mock.calls.at( -1 )![ 0 ];
			expect( props.emptyViewHeading ).toBe( 'Meet the Agent' );
			expect( props.emptyViewContent ).toBeTruthy();
			const start = props.alternativeFooter as { props: { onStart: () => void } };
			await act( async () => start.props.onStart() );

			expect( onSubmit.mock.calls[ 0 ][ 0 ] ).toBe( 'Introduce yourself.' );
		} );

		it( 'leaves the empty view alone when the host asks for no introduction', () => {
			delete ( window as WithInlineData ).agentsManagerData;
			mockUseAgentChat.mockReturnValue( agentChatReturn() );
			render( chat() );

			const props = mockAgentChat.mock.calls.at( -1 )![ 0 ];
			expect( props.emptyViewHeading ).toBeUndefined();
			expect( props.emptyViewContent ).toBeNull();
			expect( props.alternativeFooter ).toBeUndefined();
		} );

		it( 'offers the upgrade in place of the input after the introduction, when the host sends its link', () => {
			( window as WithInlineData ).agentsManagerData = {
				agentIntro: { upgradeUrl: 'https://wordpress.com/setup/plan-upgrade' },
			};
			mockUseAgentChat.mockReturnValue(
				agentChatReturn( {
					messages: [ { id: 'm1', role: 'agent', content: [ { type: 'text', text: 'Hello.' } ] } ],
				} )
			);
			render( chat() );

			const props = mockAgentChat.mock.calls.at( -1 )![ 0 ];
			const footer = props.alternativeFooter as { props: { upgradeUrl?: string } };
			expect( footer.props.upgradeUrl ).toBe( 'https://wordpress.com/setup/plan-upgrade' );
		} );

		it( 'keeps the input after the introduction when the host sends no upgrade link', () => {
			mockUseAgentChat.mockReturnValue(
				agentChatReturn( {
					messages: [ { id: 'm1', role: 'agent', content: [ { type: 'text', text: 'Hello.' } ] } ],
				} )
			);
			render( chat() );

			expect( mockAgentChat.mock.calls.at( -1 )![ 0 ].alternativeFooter ).toBeUndefined();
		} );
	} );
} );
