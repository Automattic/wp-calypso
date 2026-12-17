export interface NotificationRange {
	type: string;
	indices: [ number, number ];
	id?: string | number;
	parent?: string | number | null;
	url?: string;
}

export interface NotificationMedia {
	type: string;
	indices: [ number, number ];
	url: string;
}

export interface NotificationBlock {
	text: string;
	type?: string;
	ranges?: NotificationRange[];
	media?: NotificationMedia[];
}

export interface NotificationNote {
	id: number;
	type: string;
	read: number;
	timestamp: string;
	icon: string;
	title: string;
	noticon?: string;
	meta?: {
		ids?: {
			site?: number;
			post?: number;
			comment?: number;
			parent_comment?: number;
		};
	};
	subject: NotificationBlock[];
	header?: NotificationBlock[];
	body: NotificationBlock[];
}

export interface FetchNotificationsParams {
	type?: string;
	number?: number;
	fields?: string;
	locale?: string;
	before?: string;
	unread?: number;
}

export interface NotificationsResponse {
	notes?: NotificationNote[];
	last_seen_time?: number;
}

export interface NotificationSuggestion {
	ID: number;
	user_login: string;
	display_name: string;
	image_URL: string;
	name?: string;
}

export interface NotificationReadResponse {
	success: boolean;
	updated?: ( number | string )[];
	count?: number;
}

export type NotificationTarget = { siteId: number } & (
	{ commentId: number; postId?: number } | { commentId?: undefined; postId: number }
);

export type NotificationCommentStatus = 'approved' | 'unapproved' | 'spam' | 'trash';
