import type { getFilters } from '../panel/templates/filters';

export type FilterName = keyof ReturnType< typeof getFilters >;

export type LayoutStyle = 'detailed' | 'simplified';

export type Range = {
	type: string;
	indices: [ number, number ];
	id: string | number;
	parent: string | number | null;
	value?: string;
	url?: string;
	site_id?: number;
	post_id?: number;
	class?: string;
	style?: string;
	context?: string;
};

type Media = {
	type: 'image' | 'badge';
	indices: [ number, number ];
	url: string;
	id?: string | number;
	parent?: string | number | null;
	height?: string | number;
	width?: string | number;
	emoji?: boolean;
};

export type Subject = {
	text: string;
	ranges?: Range[];
	media?: Media[];
};

export type NotePost = {
	title: string;
	url: string;
	date: string | null;
	author_name: string;
	author_avatar?: string | null;
};

export type NoteSite = {
	name: string;
	icon: string;
	url?: string;
};

export type NoteParentComment = {
	text: string;
	author_name: string;
	author_avatar: string | null;
	author_url?: string | null;
	date: string | null;
	url: string;
	content?: Block;
};

export type NoteActor = {
	name: string;
	avatar: string;
	url?: string | null;
};

type PostActions = { 'replyto-comment'?: boolean; 'like-post'?: boolean };

type CommentActions = {
	'spam-comment'?: boolean;
	'trash-comment'?: boolean;
	'approve-comment'?: boolean;
	'edit-comment'?: boolean;
	'replyto-comment'?: boolean;
	'like-comment'?: boolean;
};

type UserActions = { follow?: boolean };

type Actions = PostActions | CommentActions | UserActions;

export type Block = {
	text: string;
	ranges?: Range[];
	media?: Media[];
	actions?: Actions;
	meta?: {
		ids?: {
			site?: number;
			post?: number;
			comment?: number;
			reply_comment?: number;
			user?: number;
		};
		links?: {
			site?: string;
			post?: string;
			comment?: string;
			reply_comment?: string;
			user?: string;
			home?: string;
		};
		titles?: {
			home?: string;
			tagline?: string;
		};
		is_mobile_button?: boolean;
	};
	type?: 'post' | 'comment' | 'user';
	nest_level?: number;
	edit_comment_link?: string;
	moderate_comments_link?: string;
};

export type BlockWithSignature = {
	block: Block;
	signature: {
		type: 'text' | 'reply' | 'prompt' | 'comment' | 'post' | 'user';
		id: number | null;
	};
};

export type Note = {
	id: number;
	type: string;
	read: number;
	noticon: string;
	timestamp: string;
	icon: string;
	url: string;
	meta?: {
		ids?: {
			site?: number;
			post?: number;
			comment?: number;
			reply_comment?: number;
			parent_comment?: number;
			user?: number;
		};
		links?: {
			site?: string;
			post?: string;
			comment?: string;
			reply_comment?: string;
			user?: string;
			home?: string;
		};
		post?: NotePost;
		site?: NoteSite;
		parent_comment?: NoteParentComment;
		actor?: NoteActor;
		actor_count?: number;
		summary?: Subject;
		heading?: string;
	};
	title: string;
	note_hash: number;
	subject: Subject[];
	header?: Subject[]; // present in some note types
	body: Block[];
};

type Inbox = {
	note_id: number;
	action: 'push';
};

export interface Client {
	noteList: Note[];
	notesRequest: 'head' | 'older' | 'panel-check' | null;
	timeout: boolean;
	isVisible: boolean;
	isShowing: boolean;
	lastSeenTime: number;
	listLoaded: boolean;
	filter: Record< string, unknown > | null;
	filteredHasMore: Record< string, boolean >;
	gettingFilteredNotes: boolean;
	filteredRefreshPending: boolean;
	retries: number;
	subscribeTry: number;
	subscribeTries: number;
	subscribing: boolean;
	subscribed: boolean;
	firstRender: boolean;
	locale: string | null;
	inbox: Inbox[];

	main: () => void;
	reschedule: ( refresh_ms?: number ) => void;
	getNote: ( note_id: number ) => Promise< boolean | undefined >;
	getNotes: () => void;
	getNotesList: () => void;
	getFilteredNotes: ( before?: number ) => void;
	refreshFilteredNotes: () => void;
	setFilter: ( filterName: FilterName ) => void;
	updateLastSeenTime: ( proposedTime: number, fromStorage: boolean ) => boolean;
	loadMore: () => void;
	hasMoreNotes: ( filterName?: FilterName ) => boolean;
	refreshNotes: () => void;
	setVisibility: ( { isShowing, isVisible }: { isShowing: boolean; isVisible: boolean } ) => void;
	retryLoad: ( filterName?: FilterName ) => void;
}
