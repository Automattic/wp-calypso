import { LoadingPlaceholder } from '@automattic/components';
import { Button } from '@wordpress/components';
import { siteLogo, Icon } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import EmptyContent from 'calypso/components/empty-content';
import { useFeedRecommendationsQuery } from 'calypso/data/reader/use-feed-recommendations-query';
import { ReaderSitesList } from 'calypso/reader/sites-list';
import { useSelector } from 'calypso/state';
import { getCurrentUser } from 'calypso/state/current-user/selectors';
import type { ReaderUser } from '@automattic/api-core';
import type { JSX } from 'react';

interface UserRecommendedBlogsProps {
	user: ReaderUser;
}

const UserRecommendedBlogs = ( { user }: UserRecommendedBlogsProps ): JSX.Element | null => {
	const { user_login: userLogin } = user;
	const translate = useTranslate();

	const {
		data: recommendedBlogs,
		isLoading,
		isError,
		refetch,
	} = useFeedRecommendationsQuery( userLogin, {
		enabled: !! userLogin,
	} );

	const currentUser = useSelector( getCurrentUser );

	if ( isLoading ) {
		return <LoadingPlaceholder />;
	}

	if ( isError ) {
		return (
			<div role="alert">
				<EmptyContent
					illustration={ null }
					title={ null }
					line={ translate( 'Couldn’t load recommendations.' ) }
					action={
						<Button variant="link" onClick={ () => refetch() }>
							{ translate( 'Retry' ) }
						</Button>
					}
				/>
			</div>
		);
	}

	if ( ! recommendedBlogs?.length ) {
		const action = currentUser?.username === userLogin && (
			<a
				className="empty-content__action button is-primary"
				href={ `/reader/list/${ userLogin }/recommended-blogs/edit/items` }
			>
				{ translate( 'Add recommendations' ) }
			</a>
		);
		return (
			<EmptyContent
				illustration={ null }
				icon={ <Icon icon={ siteLogo } size={ 48 } /> }
				title={ null }
				line={ translate( 'No blogs have been recommended yet.' ) }
				action={ action }
			/>
		);
	}

	return (
		<ReaderSitesList
			sites={ recommendedBlogs }
			followSource="user-profile-page__recommended-feeds-list"
			variant="card"
		/>
	);
};

export default UserRecommendedBlogs;
