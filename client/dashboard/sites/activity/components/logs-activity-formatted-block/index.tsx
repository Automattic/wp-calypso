/**
 * FormattedBlock turns the structured tokens produced by formatted-block-parser into React nodes.
 * Each token has a "type" (link, post, person...) and optional metadata that controls rendering
 * such as tracking attributes.
 *
 * Example:
 * renderFormattedContent({
 * 	items: [
 * 		'Updated ',
 * 		{ type: 'post', text: 'Hello World', siteId: 123, postId: 456 },
 * 	],
 * 	meta: { activity: 'activity-log', intent: 'view', adminUrl: 'https://example.com/wp-admin/' },
 * });
 * // Renders: Updated <a href="https://example.com/wp-admin/post.php?post=456&action=edit">Hello World</a>
 */
import { Link as UILink } from '@wordpress/ui';
import { addQueryArgs } from '@wordpress/url';
import { createContext, Fragment, useContext, type MouseEvent, type ReactNode } from 'react';
import isA8CForAgencies from '../../../../../lib/a8c-for-agencies/is-a8c-for-agencies';
import isJetpackCloud from '../../../../../lib/jetpack/is-jetpack-cloud';
import { isDashboardBackport } from '../../../../utils/is-dashboard-backport';
import { wpcomLink } from '../../../../utils/link';
import type { ActivityBlockContent, ActivityBlockNode, ActivityBlockMeta } from './types';

type BlockClickHandler = ( event: MouseEvent< HTMLAnchorElement > ) => void;

type BlockRenderer = ( args: {
	content: ActivityBlockNode;
	children: ReactNode[];
	onClick: BlockClickHandler | undefined;
	meta: ActivityBlockMeta;
} ) => ReactNode;

interface FormattedBlockProps {
	content: ActivityBlockContent;
	onClick: BlockClickHandler | undefined;
	meta: ActivityBlockMeta;
}

const Strong = ( { children }: { children: ReactNode } ) => <strong>{ children }</strong>;

const Emphasis = ( { children }: { children: ReactNode } ) => <em>{ children }</em>;

const Preformatted = ( { children }: { children: ReactNode } ) => <pre>{ children }</pre>;

const isWordPressDotComUrl = ( url?: string | null ) =>
	!! url && url.startsWith( 'https://wordpress.com/' ); // we want the extra slash at the end because other subdomains could be used to trick this check (e.g. wordpress.com.malicious-site.com)

const getWpcomHref = ( url: string ) => ( url.startsWith( '/' ) ? wpcomLink( url ) : url );

const getAdminHref = (
	adminUrl: string | undefined,
	path: string,
	args?: Record< string, string | number >
) => ( adminUrl ? addQueryArgs( `${ adminUrl.replace( /\/?$/, '/' ) }${ path }`, args ) : null );

const Link: BlockRenderer = ( { content, children, onClick, meta } ) => {
	const { url, activity, section, intent } = content;

	if ( ! url ) {
		return <Fragment>{ children }</Fragment>;
	}

	if ( isWordPressDotComUrl( url ) && ( isJetpackCloud() || isA8CForAgencies() ) ) {
		return <Fragment>{ children }</Fragment>;
	}

	return (
		<UILink
			openInNewTab
			href={ getWpcomHref( url ) }
			onClick={ onClick }
			data-activity={ activity ?? meta.activity }
			data-section={ section ?? meta.section }
			data-intent={ intent ?? meta.intent }
		>
			{ children }
		</UILink>
	);
};

const FilePath = ( { children }: { children: ReactNode } ) => (
	<div>
		<code>{ children }</code>
	</div>
);

const Post: BlockRenderer = ( { content, children, onClick, meta } ) => {
	if ( isJetpackCloud() || isA8CForAgencies() ) {
		return <Fragment>{ children }</Fragment>;
	}

	const { postId } = content;
	const href = postId
		? getAdminHref( meta.adminUrl, 'post.php', { post: postId, action: 'edit' } )
		: null;

	if ( ! href ) {
		return <Fragment>{ children }</Fragment>;
	}

	return (
		<UILink openInNewTab href={ href } onClick={ onClick }>
			{ children }
		</UILink>
	);
};

const Media: BlockRenderer = ( { content, children, onClick, meta } ) => {
	if ( isJetpackCloud() || isA8CForAgencies() ) {
		return <Fragment>{ children }</Fragment>;
	}

	const { mediaId, activity, intent, section } = content;
	const href = mediaId ? getAdminHref( meta.adminUrl, 'upload.php', { item: mediaId } ) : null;

	if ( ! href ) {
		return <Fragment>{ children }</Fragment>;
	}

	return (
		<UILink
			openInNewTab
			href={ href }
			onClick={ onClick }
			data-activity={ activity ?? meta.activity }
			data-section={ section ?? meta.section ?? 'media' }
			data-intent={ intent ?? meta.intent ?? 'edit' }
		>
			{ children }
		</UILink>
	);
};

const Comment: BlockRenderer = ( { content, children, onClick, meta } ) => {
	if ( isJetpackCloud() || isA8CForAgencies() ) {
		return <Fragment>{ children }</Fragment>;
	}

	const { commentId } = content;
	const href = commentId
		? getAdminHref( meta.adminUrl, 'comment.php', { action: 'editcomment', c: commentId } )
		: null;

	if ( ! href ) {
		return <Fragment>{ children }</Fragment>;
	}

	return (
		<UILink openInNewTab href={ href } onClick={ onClick }>
			{ children }
		</UILink>
	);
};

const Person: BlockRenderer = ( { content, children, onClick, meta } ) => {
	if ( isJetpackCloud() || isA8CForAgencies() ) {
		return <Fragment>{ children }</Fragment>;
	}

	const { userId, activity, intent, section } = content;
	const href = userId ? getAdminHref( meta.adminUrl, 'user-edit.php', { user_id: userId } ) : null;

	if ( ! href ) {
		return <Fragment>{ children }</Fragment>;
	}

	return (
		<UILink
			openInNewTab
			href={ href }
			onClick={ onClick }
			data-activity={ activity ?? meta.activity }
			data-section={ section ?? meta.section ?? 'users' }
			data-intent={ intent ?? meta.intent ?? 'edit' }
		>
			{ children }
		</UILink>
	);
};

const Plugin: BlockRenderer = ( { content, children, onClick, meta } ) => {
	if ( isJetpackCloud() || isA8CForAgencies() ) {
		return <Fragment>{ children }</Fragment>;
	}

	const { pluginSlug, activity, section, intent } = content;
	const href = pluginSlug ? getAdminHref( meta.adminUrl, 'plugins.php', { s: pluginSlug } ) : null;

	if ( ! href ) {
		return <Fragment>{ children }</Fragment>;
	}

	return (
		<UILink
			openInNewTab
			href={ href }
			onClick={ onClick }
			data-activity={ activity ?? meta.activity }
			data-section={ section ?? meta.section ?? 'plugins' }
			data-intent={ intent ?? meta.intent ?? 'view' }
		>
			{ children }
		</UILink>
	);
};

const Theme: BlockRenderer = ( { content, children, onClick, meta } ) => {
	if ( isJetpackCloud() || isA8CForAgencies() ) {
		return <Fragment>{ children }</Fragment>;
	}

	const { themeSlug, activity, intent, section } = content;
	const href = themeSlug ? getAdminHref( meta.adminUrl, 'themes.php', { theme: themeSlug } ) : null;

	if ( ! href ) {
		return <Fragment>{ children }</Fragment>;
	}

	return (
		<UILink
			openInNewTab
			href={ href }
			onClick={ onClick }
			data-activity={ activity ?? meta.activity }
			data-section={ section ?? meta.section ?? 'themes' }
			data-intent={ intent ?? meta.intent ?? 'view' }
		>
			{ children }
		</UILink>
	);
};

// Outside the dashboard app itself, backup ranges keep opening the Backup page.
const isInDashboardApp = () =>
	! isDashboardBackport() && ! isJetpackCloud() && ! isA8CForAgencies();

/**
 * Whether backup ranges open the backup's details. The dashboard provides it from its `AppConfig`;
 * classic Calypso also renders these blocks, so this module must not import the dashboard app.
 */
export const BackupDetailsLinksContext = createContext( false );

// A component rather than a plain renderer, because renderers are called as functions and can't use hooks.
function BackupBlock( { content, children, onClick, meta }: Parameters< BlockRenderer >[ 0 ] ) {
	const backupDetailsLinks = useContext( BackupDetailsLinksContext );
	const { url, siteSlug, rewindId, activity, intent, section } = content;

	const backupDetailsPath =
		! url && siteSlug && rewindId && backupDetailsLinks && isInDashboardApp()
			? `/sites/${ siteSlug }/backups/${ rewindId }`
			: null;
	const href = url ?? ( siteSlug ? `/backup/${ siteSlug }` : null );

	if ( ! href ) {
		return <Fragment>{ children }</Fragment>;
	}

	return (
		<UILink
			href={ backupDetailsPath ?? getWpcomHref( href ) }
			onClick={ onClick }
			data-activity={ activity ?? meta.activity }
			data-section={ section ?? meta.section ?? 'backups' }
			data-intent={ intent ?? meta.intent ?? 'view' }
		>
			{ children }
		</UILink>
	);
}

const Backup: BlockRenderer = ( args ) => <BackupBlock { ...args } />;

const blockTypeMapping: Record< string, BlockRenderer > = {
	b: ( { children } ) => <Strong>{ children }</Strong>,
	strong: ( { children } ) => <Strong>{ children }</Strong>,
	i: ( { children } ) => <Emphasis>{ children }</Emphasis>,
	em: ( { children } ) => <Emphasis>{ children }</Emphasis>,
	pre: ( { children } ) => <Preformatted>{ children }</Preformatted>,
	a: Link,
	link: Link,
	filepath: ( { children } ) => <FilePath>{ children }</FilePath>,
	post: Post,
	media: Media,
	comment: Comment,
	person: Person,
	plugin: Plugin,
	theme: Theme,
	backup: Backup,
};

// exported for testing only to make sure we test backward compatibility
export const createFormattedBlock = ( mapping: Record< string, BlockRenderer > ) => {
	const FormattedBlock = ( { content, onClick, meta }: FormattedBlockProps ): ReactNode => {
		if ( typeof content === 'string' ) {
			return <>{ content }</>;
		}

		const nestedContent = content.children ?? [];
		const { type, text } = content;

		if ( type === undefined && nestedContent.length === 0 ) {
			return text ? <>{ text }</> : null;
		}

		const children = nestedContent.map( ( child, index ) => (
			<FormattedBlock key={ index } content={ child } onClick={ onClick } meta={ meta } />
		) );

		if ( type ) {
			const renderer = mapping[ type ];
			if ( renderer ) {
				return renderer( { content, children, onClick, meta } );
			}
		}

		return <>{ children }</>;
	};

	return FormattedBlock;
};

const FormattedBlock = createFormattedBlock( blockTypeMapping );

export const renderFormattedContent = ( {
	items,
	onClick = null,
	meta = {},
}: {
	items: ActivityBlockContent[];
	onClick?: BlockClickHandler | null;
	meta?: ActivityBlockMeta;
} ): ReactNode[] =>
	items.map( ( item, index ) => (
		<FormattedBlock key={ index } content={ item } onClick={ onClick ?? undefined } meta={ meta } />
	) );

export default FormattedBlock;
