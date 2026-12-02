import { __experimentalHeading as Heading } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useId } from 'react';
import { RecommendedBlogGroups } from 'calypso/reader/components/recommended-blog-groups';
import { useFollowedTags } from 'calypso/reader/data/tags';
import { READER_SEARCH } from 'calypso/reader/follow-sources';
import { getRecommendedBlogGroups } from 'calypso/reader/onboarding-rsm/recommended-blogs/groups';

import './recommended-blogs.scss';

export default function FollowedInterestRecommendations() {
	const { data: followedTags, isPending, isError } = useFollowedTags();
	const headingId = useId();
	if ( isPending || isError ) {
		return null;
	}
	const groups = getRecommendedBlogGroups( followedTags.map( ( tag ) => tag.slug ) );
	if ( groups.length === 0 ) {
		return null;
	}

	return (
		<section className="search-stream__recommended-blogs" aria-labelledby={ headingId }>
			<Heading level={ 2 } id={ headingId } className="search-stream__recommended-blogs-title">
				{ __( 'Blogs to follow' ) }
			</Heading>
			<RecommendedBlogGroups groups={ groups } mode="follow" followSource={ READER_SEARCH } />
		</section>
	);
}
