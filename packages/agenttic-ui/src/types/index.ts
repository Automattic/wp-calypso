// UI package should not import agent communication types
import type { ChatPosition } from '../utils/chatPosition';
import type { ComponentType } from 'react';

// Define UI-specific types locally

// One-shot layout command for the floating panel. Executes when `id` changes
// (never on mount — mount uses the seed props), placing the panel at `side`'s
// corner and, with `resetSize`, restoring the built-in default size. Fires the
// same persistence callbacks as user gestures, so consumer-persisted state
// stays in sync. `id` must be monotonic for the panel's lifetime — keep the
// counter in state that survives the issuing component's remounts.
export interface LayoutCommand {
	id: number;
	side: ChatPosition;
	resetSize?: boolean;
}

export interface ChatSize {
	width: number;
	height: number;
}

// Per-side gap (px) between the viewport edges and the floating panel's
// allowed area. See AgentUIProps.boundaryInset.
export interface BoundaryInsets {
	top: number;
	right: number;
	bottom: number;
	left: number;
}

export interface SuggestionOption {
	id: string;
	label: string;
	value: string; // Appended to the parent suggestion's prompt with boundary whitespace normalized
}

export interface Suggestion {
	id: string;
	label: string;
	description?: string;
	prompt?: string;
	action?: () => boolean | Promise< boolean >;
	autoSubmit?: boolean; // When true, clicking the suggestion automatically submits it to the LLM
	options?: SuggestionOption[]; // When present, renders as a dropdown picker
	disabled?: boolean; // Greyed out and inert. For a feature with nothing to act on yet; drop one the user can never use
	disabledReason?: string; // Tooltip on a disabled suggestion, explaining what would make it usable
}

export type ChecklistItemStatus = 'todo' | 'in-progress' | 'done' | 'skipped';

// A checklist task is a suggestion with a status: clicking one submits like a
// suggestion does. `done` and `skipped` items are settled and inert.
export interface ChecklistItem extends Omit< Suggestion, 'options' > {
	status?: ChecklistItemStatus; // Defaults to 'todo'
}

export interface QuestionChoice {
	label: string;
	message?: string;
	description?: string;
	presentation?: unknown;
}

export interface QuestionPrompt {
	question: string;
	choices: QuestionChoice[];
}

// Agent message source/citation. Mirrors AgentsApiSource from
// @automattic/agenttic-client so the UI package stays free of agent
// communication imports.
export interface AgentSource {
	id?: string;
	title?: string;
	url?: string;
	label?: string;
	metadata?: Record< string, unknown >;
}

export interface Message {
	id: string;
	role: 'user' | 'agent';
	content: Array< {
		type: 'text' | 'component' | 'context' | 'data';
		text?: string;
		component?: React.ComponentType;
		componentProps?: any;
		data?: Record< string, unknown >;
	} >;
	timestamp: number;
	archived: boolean;
	showIcon: boolean;
	icon?: string;
	actions?: MessageAction[];
	disabled?: boolean;
	reactKey?: string; // Stable key for React rendering (prevents unmount/remount during updates)
	sources?: AgentSource[]; // Agent message sources/citations rendered beneath the body
	/** Starts a turn though no user message shows before it, such as a reply to a click in a message. */
	startsTurn?: boolean;
	/** Added by the host and not sent to the agent, so no turn answers it. */
	isUiOnly?: boolean;
}

/**
 * `latest-turn`: inline on the latest turn; on earlier turns, in a panel that floats below the
 * message on hover and docks into a row once one of its buttons is pressed.
 */
export type MessageActionVisibility = 'always' | 'latest-turn';

export interface MessageActionButton {
	type?: 'button';
	id: string;
	icon?: React.ReactNode;
	label: string;
	onClick: ( message: Message ) => void | Promise< void >;
	tooltip?: string;
	disabled?: boolean;
	pressed?: boolean;
	showLabel?: boolean;
	order?: number;
	/** When the action shows. Defaults to `always`. */
	visibility?: MessageActionVisibility;
}

export interface MessageActionComponent {
	type: 'component';
	id: string;
	label?: string;
	component: React.ComponentType< any >;
	componentProps?: Record< string, unknown >;
	order?: number;
	/** When the action shows. Defaults to `always`. */
	visibility?: MessageActionVisibility;
}

export type MessageAction = MessageActionButton | MessageActionComponent;

// UI package only exports UI-specific types

// UI component props - no agent communication concerns
export interface AgentUIProps {
	// Core data from agent hook
	messages: Message[];
	isProcessing: boolean;
	/** Whether the latest reply is still streaming. Defaults to `isProcessing`. */
	isStreaming?: boolean;
	/** Whether reply text is streaming in. When set, it drives the thinking indicator. */
	isReplying?: boolean;
	error?: string | null;
	/**
	 * An error shown as a notice in the message list, alongside or instead of `error`. The message
	 * list reads its message out as written when it appears or changes; `EmbeddedAgentUI` doesn't.
	 */
	errorNotice?: NoticeConfig;
	onSubmit: ( message: string, files?: File[] ) => void | Promise< void >;

	// UI-specific props
	className?: string;
	style?: React.CSSProperties;
	variant?: 'floating' | 'embedded';
	triggerIcon?: React.ReactNode;
	triggerTitle?: string; // Title shown next to the icon in the 'minimized' state (defaults to 'Ask AI')
	placeholder?: string | string[];
	notice?: NoticeConfig;
	// Return false to block a submit. Typed text stays in the input; a blocked
	// auto-submit suggestion stays in the list and never overwrites the input.
	beforeSubmit?: ( message: string, source: SubmitSource ) => boolean;
	leadingActions?: React.ReactNode; // Pinned to the start of the composer's actions row
	trailingActions?: TrailingActions; // Grouped with the submit button; see TrailingActions
	onOpen?: () => void;
	onExpand?: () => void;
	onClose?: () => void;
	onStop?: () => void; // Optional callback to stop current request
	emptyView?: React.ReactNode;
	floatingChatState?: ChatState;
	suggestions?: Suggestion[];
	clearSuggestions?: () => void;
	onSuggestionClick?: (
		selectedSuggestion: Suggestion,
		availableSuggestions: Suggestion[]
	) => void;
	onSuggestionsRendered?: ( shown: Suggestion[] ) => void;
	messageRenderer?: ComponentType< { children: string } >;
	messagesPosition?: 'top' | 'bottom';
	// Render an avatar next to agent text responses. Defaults to false; when
	// false no icon is shown, preserving the prior behaviour. Individual
	// messages still control eligibility via their `showIcon` flag.
	showAgentIcon?: boolean;
	expandOnClick?: boolean;
	expandOnHover?: boolean;

	// Controlled input props (optional)
	inputValue?: string;
	onInputChange?: ( value: string ) => void;

	// Drag and drop props
	draggableStates?: ChatState[]; // Specify which chat states allow dragging (defaults to ['expanded'] for backward compatibility)
	boundaryInset?: number | Partial< BoundaryInsets >; // Gap (px) between the viewport edges and the floating panel's allowed area (anchor, drag and resize bounds). A number applies to all sides; an object overrides per side. Every side defaults to 16. E.g. { top: 80 } keeps the panel out from under a fixed header
	freeDrag?: boolean; // Keep the panel where dropped instead of snapping to a corner (position is ephemeral, resets on reload/resize)
	initialFreeDragPosition?: { x: number; y: number }; // Seed the free-drag pixel position on mount (only applied when freeDrag is on)
	onFreeDragEnd?: ( position: { x: number; y: number } ) => void; // Reports the dropped free-drag pixel position so consumers can persist it

	// Resize props (honored only for variant="floating" in the expanded state).
	// The package stays stateless about persistence: defaultSize seeds the
	// initial size, onResizeEnd reports the committed size for the consumer to persist.
	resizable?: boolean | 'horizontal' | 'vertical'; // Enable resize of the expanded floating panel. true = both axes (all 8 handles), 'horizontal' = width only (left/right edges), 'vertical' = height only (top/bottom edges), false/omitted = off (defaults to false)
	defaultSize?: ChatSize; // Uncontrolled seed; falls back to { width: COMPACT_WIDTH, height: EXPANDED_HEIGHT }
	size?: ChatSize; // Controlled size; when set, the panel reconciles to it (animating when expanded). Undefined = uncontrolled defaultSize path
	minSize?: Partial< ChatSize >; // Floor; defaults to { width: 372, height: 520 } (today's size)
	maxSize?: Partial< ChatSize >; // Ceiling; clamped to the live constraint box. Defaults to the box itself
	onResize?: ( size: ChatSize ) => void; // Fires every pointermove frame for live reflow only — do NOT persist from here
	onResizeEnd?: ( size: ChatSize ) => void; // Fires once on pointer-up with the final committed size (the persistence hook)

	// i18n
	locale?: string; // Language locale (e.g., 'es', 'fr', 'de-DE'). Defaults to 'en'

	// Input validation
	maxInputLength?: number; // Maximum character limit for input (defaults to 600)
	onInputLimitExceeded?: () => void; // Callback when input exceeds max length

	// Thinking message customization
	thinkingMessage?: string; // Custom text to display when the agent is processing (defaults to "Thinking…")

	// Chat position props
	initialChatPosition?: ChatPosition;
	onChatPositionChange?: ( position: ChatPosition ) => void;
	layoutCommand?: LayoutCommand; // One-shot reposition of the floating panel; executes when `id` changes (see LayoutCommand)

	// Typing status callback
	onTypingStatusChange?: ( isTyping: boolean ) => void;

	// Optional attachment controls for embedded consumers.
	allowAttachments?: boolean;
	acceptedFileTypes?: string[];
}

export interface NoticeConfig {
	icon?: React.ReactNode | null | false;
	/** As `errorNotice`, shows a message card with this title, `message` below it and `action.href` as its link, or with `action` and `secondaryAction` as two links below `message` when both have `href`; an action without `href` has no place on the card. */
	title?: string;
	message: string;
	action?:
		| { label: string; onClick: () => void; href?: never }
		| {
				label: string;
				href: string;
				target?: React.HTMLAttributeAnchorTarget;
				rel?: string;
				/** Runs before the link opens, for example to record the click. */
				onClick?: () => void;
		  };
	/** Shown after `action`. A titled message card shows it only when both have `href`. */
	secondaryAction?: NoticeConfig[ 'action' ];
	dismissible?: boolean;
	onDismiss?: () => void;
	status?: 'success' | 'warning' | 'error';
}

export type SubmitSource = 'input' | 'suggestion';

// Content grouped with the composer's submit button. A node renders right
// before it; a function receives the ready-made submit button and decides the
// order itself, so it must render `submit` or the composer loses its Send.
export type TrailingActions = React.ReactNode | ( ( submit: React.ReactNode ) => React.ReactNode );

// UI-specific types for existing components
export interface ChatProps extends AgentUIProps {
	floatingChatState?: ChatState;
}

export type ChatState = 'collapsed' | 'minimized' | 'compact' | 'expanded';

// Hook Types
export interface UseChatReturn {
	state: ChatState;
	initialState: ChatState;
	setState: ( state: ChatState ) => void;
	isOpen: boolean;
	open: () => void;
	close: () => void;
	toggle: () => void;
}

export interface UseInputReturn {
	value: string;
	setValue: ( value: string ) => void;
	clear: () => void;
	textareaRef: React.RefObject< HTMLTextAreaElement | null >;
	handleKeyDown: ( e: React.KeyboardEvent< HTMLTextAreaElement > ) => void;
	adjustHeight: () => void;
}
