import { recordTracksEvent, withSiteContext } from '@automattic/calypso-analytics';
import { useEffect, createInterpolateElement, useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { useSearchParams } from 'react-router-dom';
import { useHelpCenterArticleScroll } from '../../hooks/use-help-center-article-scroll';
import { useHelpCenterArticleTabComponent } from '../../hooks/use-help-center-article-tab-component';
import { usePostByUrl } from '../../hooks/use-post-by-url';
import { BackToTopButton } from '../back-to-top-button';
import ArticleContent from './help-center-article-content';

import './help-center-article.scss';

declare const __i18n_text_domain__: string;

export const HelpCenterArticle = ( {
	sectionName,
	currentSiteDomain,
	isEligibleForChat,
	forceEmailSupport,
	siteId,
	openLinksInNewTab,
	showOpenPageLink,
}: {
	sectionName: string;
	currentSiteDomain?: string;
	isEligibleForChat: boolean;
	forceEmailSupport: boolean;
	/** Site the support session is about, attached as `blog_id` on Tracks events. */
	siteId?: number | string;
	/** Open the guide's links in a new tab. See `useContentFilter`. */
	openLinksInNewTab?: boolean;
	/** Show the "Open support page" link under the title. Defaults to true. */
	showOpenPageLink?: boolean;
} ) => {
	const [ searchParams ] = useSearchParams();
	const postUrl = searchParams.get( 'link' ) || '';
	const query = searchParams.get( 'query' );

	const elementRef = useRef< HTMLDivElement | null >( null );
	const scrollParentRef = useRef< HTMLElement | null >( null );

	useEffect( () => {
		if ( elementRef.current ) {
			scrollParentRef.current = elementRef.current?.closest( '.help-center__container-content' );
		}
	}, [ elementRef ] );

	const { data: post, isLoading, error } = usePostByUrl( postUrl, sectionName );
	useHelpCenterArticleTabComponent( post?.content );
	useHelpCenterArticleScroll( post?.ID, scrollParentRef );
	useEffect( () => {
		//If a url includes an anchor, let's scroll this into view!
		if ( postUrl?.includes( '#' ) && post?.content ) {
			setTimeout( () => {
				const anchorId = postUrl.split( '#' ).pop();
				if ( anchorId ) {
					const element = document.getElementById( anchorId );
					if ( element ) {
						element.scrollIntoView( { behavior: 'instant' } );
					}
				}
			}, 100 );
		}
	}, [ postUrl, post ] );

	useEffect( () => {
		if ( post ) {
			const tracksData = withSiteContext(
				{
					force_site_id: true,
					location: 'help-center',
					section: sectionName,
					result_url: post.URL,
					post_id: post.ID,
					// Article blog, not the site the user needs help with.
					article_blog_id: post.site_ID,
					search_query: query,
					article_source: post.source,
				},
				'support_site',
				siteId
			);

			recordTracksEvent( 'calypso_helpcenter_article_viewed', tracksData );
		}
	}, [ post, query, sectionName, siteId ] );

	// Trigger event for each section scrolled into view
	useEffect( () => {
		if ( elementRef.current ) {
			const observer = new IntersectionObserver(
				( entries ) => {
					entries.forEach( ( entry ) => {
						if ( entry.isIntersecting ) {
							const tracksData = withSiteContext(
								{
									force_site_id: true,
									location: 'help-center',
									post_url: post?.URL,
									post_id: post?.ID,
									// Article blog, not the site the user needs help with.
									article_blog_id: post?.site_ID,
									section_id: entry?.target?.id,
								},
								'support_site',
								siteId
							);
							recordTracksEvent( 'calypso_helpcenter_article_section_view', tracksData );
							observer.unobserve( entry.target ); // Unobserve after first intersection
						}
					} );
				},
				{ threshold: 0.1 }
			);

			const h2Elements = elementRef.current.querySelectorAll( 'h2' );
			h2Elements.forEach( ( h2 ) => observer.observe( h2 ) );

			return () => {
				observer.disconnect();
			};
		}
	}, [ elementRef, post?.ID, post?.URL, post?.site_ID, siteId ] );

	return (
		<div className="help-center-article" ref={ elementRef }>
			{ ! error && (
				<ArticleContent
					post={ post }
					isLoading={ isLoading }
					currentSiteDomain={ currentSiteDomain }
					isEligibleForChat={ isEligibleForChat }
					forceEmailSupport={ forceEmailSupport }
					openLinksInNewTab={ openLinksInNewTab }
					showOpenPageLink={ showOpenPageLink }
				/>
			) }
			{ ! isLoading && error && (
				<p className="help-center-article__error">
					{ createInterpolateElement(
						__(
							"Sorry, we couldn't load that article. <url>Click here</url> to open it in a new tab",
							__i18n_text_domain__
						),
						{
							url: <a target="_blank" rel="noopener noreferrer" href={ postUrl } />,
						}
					) }
				</p>
			) }
			<BackToTopButton />
		</div>
	);
};
