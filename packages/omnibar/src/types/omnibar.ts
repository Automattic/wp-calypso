import type { AdminBarNode } from './admin-bar';

export interface OmnibarNode {
	id: string;
	title?: string;
	label?: string;
	tooltip?: string;
	icon?: React.ReactElement;
	group?: boolean;
	variant?: 'secondary';
	href?: string;
	target?: string;
	rel?: string;
	onClick?: ( event: React.MouseEvent ) => void;
	disabled?: boolean;
	active?: boolean;
	className?: string;
	meta?: UserInfoNodeMeta;
	render?: ( node: OmnibarNode ) => React.ReactNode;
	children?: OmnibarNode[];
}

export type OmnibarNodeBuilders = Record<
	string,
	( adminBarNode: AdminBarNode ) => Partial< OmnibarNode > | null
>;

export type OmnibarHrefResolver = ( href: string ) => string;

export type OmnibarNodeTransformer = ( node: OmnibarNode ) => OmnibarNode;

export interface UserInfoNodeMeta {
	displayName?: string;
	username?: string;
}

export interface OmnibarNodes {
	home?: OmnibarNode;
	site?: OmnibarNode;
	siteNodes?: OmnibarNode[];
	userNodes?: OmnibarNode[];
	user?: OmnibarNode;
}

export interface OmnibarProps {
	nodes: OmnibarNodes;
	onClickResponsiveMenu?: () => void;
	/**
	 * Called when a link node is clicked, after the node's own `onClick`. Call
	 * `event.preventDefault()` to handle the navigation, e.g. with a client-side router.
	 */
	onClickLink?: ( event: React.MouseEvent, node: OmnibarNode ) => void;
	className?: string;
}
