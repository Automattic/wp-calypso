import './styles.scss';
import { shuffle } from '@automattic/js-utils';
import { __experimentalHStack as HStack, Button, Spinner } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { useMemo, type JSX } from 'react';
import { useFeedRecommendationsQuery } from 'calypso/data/reader/use-feed-recommendations-query';
import { ReaderSitesList } from 'calypso/reader/sites-list';
import { useDispatch } from 'calypso/state';
import { recordReaderTracksEvent } from 'calypso/state/reader/analytics/actions';

interface RecommendedBlogsProps {
	userLogin?: string;
}

function RecommendedBlogs( { userLogin }: RecommendedBlogsProps ): JSX.Element | null {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const {
		isLoading,
		isError,
		data: recommendedBlogs,
		refetch,
	} = useFeedRecommendationsQuery( userLogin );
	const shuffledBlogs = useMemo(
		() =>
			shuffle( recommendedBlogs )
				.filter( ( blog ) => blog.feedUrl )
				.slice( 0, 3 ),
		[ recommendedBlogs ]
	);

	return (
		<div className="user-hovercard__recommended-blogs">
			<div className="user-hovercard__recommended-blogs-header">
				<h5 className="user-hovercard__recommended-blogs-title">
					{ translate( 'Recommended blogs' ) }
				</h5>
				<a
					className="user-hovercard__recommended-blogs-view-all"
					href={ `/reader/users/${ userLogin }/recommended-blogs` }
					onClick={ () =>
						dispatch(
							recordReaderTracksEvent( 'calypso_reader_user_hovercard_profile_clicked', {
								source: 'recommended_blogs',
							} )
						)
					}
				>
					{ translate( 'View all' ) }
				</a>
			</div>

			{ isLoading && (
				<div className="wp-spinner-wrapper" style={ { marginTop: '10px' } }>
					<Spinner />
				</div>
			) }
			{ isError && (
				<HStack justify="flex-start" role="alert">
					<span>{ translate( 'Couldn’t load recommendations.' ) }</span>
					<Button variant="link" onClick={ () => refetch() }>
						{ translate( 'Retry' ) }
					</Button>
				</HStack>
			) }
			{ ! isLoading && ! isError && (
				<ReaderSitesList
					sites={ shuffledBlogs }
					followSource="user-hovercard__recommended-sites-list"
					variant="compact"
					siteIconSize={ 30 }
				/>
			) }
		</div>
	);
}

export default RecommendedBlogs;
