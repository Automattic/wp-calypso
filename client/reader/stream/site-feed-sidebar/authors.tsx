import { isPostKeyLike } from '@automattic/api-core';
import {
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { useMemo } from 'react';
import ReaderAuthorLink from 'calypso/blocks/reader-author-link';
import UserAvatar from 'calypso/blocks/user-avatar';
import { useCachedPosts } from 'calypso/reader/data/post/cache';
import { isAuthorNameBlocked } from 'calypso/reader/lib/author-name-blocklist';
import { useDispatch } from 'calypso/state';
import { recordReaderTracksEvent } from 'calypso/state/reader/analytics/actions';

const RECENT_POSTS_FOR_AUTHORS = 20;

interface SidebarAuthor {
	ID?: number;
	name: string;
	wpcom_login: string;
	avatar_URL?: string;
}

interface FeedSidebarAuthorsProps {
	streamItems?: Array< Record< string, unknown > >;
}

export function FeedSidebarAuthors( { streamItems = [] }: FeedSidebarAuthorsProps ) {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const postKeys = useMemo(
		() => streamItems.filter( isPostKeyLike ).slice( 0, RECENT_POSTS_FOR_AUTHORS ),
		[ streamItems ]
	);
	const posts = useCachedPosts( postKeys );

	const authors: SidebarAuthor[] = [];
	const seenLogins = new Set< string >();
	for ( const post of posts ) {
		const author = post?.author as Partial< SidebarAuthor > | undefined;
		const login = author?.wpcom_login;
		const name = author?.name;
		if ( ! login || ! name || isAuthorNameBlocked( name ) || seenLogins.has( login ) ) {
			continue;
		}
		seenLogins.add( login );
		authors.push( { ...author, name, wpcom_login: login } );
	}

	if ( ! authors.length ) {
		return null;
	}

	// ReaderAuthorLink only sends this event when it has a post, and this list has none.
	const recordAuthorClick = () => {
		dispatch(
			recordReaderTracksEvent( 'calypso_reader_author_link_clicked', {
				source: 'sidebar_authors',
			} )
		);
	};

	return (
		<div className="reader-feed-sidebar-authors">
			<h2>{ translate( 'Authors' ) }</h2>
			<VStack spacing={ 3 }>
				{ authors.map( ( author ) => (
					<HStack key={ author.wpcom_login } justify="flex-start" spacing={ 3 }>
						<UserAvatar user={ author } size={ 32 } />
						<VStack spacing={ 0 }>
							<ReaderAuthorLink author={ author } onClick={ recordAuthorClick }>
								{ author.name }
							</ReaderAuthorLink>
							<span className="reader-feed-sidebar-authors__login">
								<span dir="ltr">@{ author.wpcom_login }</span>
							</span>
						</VStack>
					</HStack>
				) ) }
			</VStack>
		</div>
	);
}
