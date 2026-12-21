import { agencyAnnouncementsQuery } from '@automattic/api-queries';
import { useLocale } from '@automattic/i18n-utils';
import { useQuery } from '@tanstack/react-query';
import {
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Card, CardBody, CardMedia } from '../../../components/card';
import { SectionHeader } from '../../../components/section-header';
import { Text } from '../../../components/text';
import { formatDate, parseYmdLocal } from '../../../utils/datetime';
import { usePrototypeOverrides } from '../../components/prototype-controls/use-prototype-overrides';
import { RowArrows, useRowScroll } from '../../components/showcase/row-arrows';
import {
	AnnouncementCtas,
	AnnouncementLogoImage,
	bindLastWords,
	isSafeCtaUrl,
} from '../news/announcement-parts';
import { SAMPLE_FEED } from './sample-feed';
import type { AnnouncementActionProps } from '../news/announcement-parts';
import type { Announcement } from '../news/announcements';

const NO_ANNOUNCEMENTS: Announcement[] = [];

function getDate( announcement: Announcement ) {
	const { when } = announcement;
	if ( ! when ) {
		return null;
	}
	const date = parseYmdLocal( when.date ) ?? new Date( when.date );
	return isNaN( date.getTime() ) ? null : date;
}

function useShortDate( announcement: Announcement ) {
	const locale = useLocale();
	const date = getDate( announcement );
	return date ? formatDate( date, locale, { month: 'short', day: 'numeric' } ) : '';
}

/** The picture at the top of a card; items without one show their logo instead. */
function CardPicture( { announcement }: { announcement: Announcement } ) {
	return (
		<CardMedia className="a4a-home-feed__media">
			{ announcement.image ? (
				<img src={ announcement.image } alt="" />
			) : (
				<span className="a4a-home-feed__media-logo">
					<AnnouncementLogoImage logo={ announcement.logo } size={ 40 } />
				</span>
			) }
		</CardMedia>
	);
}

function NewsItem( {
	announcement,
	...actionProps
}: { announcement: Announcement } & AnnouncementActionProps ) {
	const date = useShortDate( announcement );
	return (
		<li className="a4a-home-feed__news-item">
			<VStack spacing={ 2 } justify="flex-start">
				<HStack spacing={ 2 } justify="flex-start">
					<AnnouncementLogoImage logo={ announcement.logo } size={ 16 } />
					<Text size={ 12 }>{ date }</Text>
				</HStack>
				<Text size={ 15 } weight={ 500 } lineHeight="20px">
					{ bindLastWords( announcement.headline ) }
				</Text>
				<Text lineHeight="20px" className="a4a-home-feed__excerpt">
					{ announcement.description }
				</Text>
			</VStack>
			<div className="a4a-home-feed__ctas">
				<AnnouncementCtas announcement={ announcement } primaryVariant="link" { ...actionProps } />
			</div>
		</li>
	);
}

/** News in one bordered box, the items side by side with a line between them, scrolling sideways. */
function News( { items, ...actionProps }: { items: Announcement[] } & AnnouncementActionProps ) {
	const { rowRef, canScroll, page } = useRowScroll< HTMLUListElement >();
	return (
		<section className="a4a-home-feed__news">
			<SectionHeader
				level={ 3 }
				title={ __( 'News and updates' ) }
				actions={
					<RowArrows
						canScroll={ canScroll }
						page={ page }
						labels={ { previous: __( 'Previous news' ), next: __( 'Next news' ) } }
					/>
				}
			/>
			<Card className="a4a-home-feed__news-box">
				<ul ref={ rowRef } className="a4a-home-feed__news-row">
					{ items.map( ( announcement ) => (
						<NewsItem key={ announcement.id } announcement={ announcement } { ...actionProps } />
					) ) }
				</ul>
			</Card>
		</section>
	);
}

function NextEvent( {
	announcement,
	...actionProps
}: { announcement: Announcement } & AnnouncementActionProps ) {
	const locale = useLocale();
	const date = getDate( announcement );
	const details = [
		date &&
			formatDate( date, locale, {
				weekday: 'short',
				month: 'short',
				day: 'numeric',
				hour: 'numeric',
				minute: '2-digit',
				timeZoneName: 'short',
			} ),
		announcement.place,
		announcement.subtitle,
	].filter( Boolean );
	return (
		<Card className="a4a-home-feed__card">
			<CardBody className="a4a-home-feed__body">
				<VStack spacing={ 2 } justify="flex-start">
					<Text size={ 12 }>{ details.join( ' · ' ) }</Text>
					<Text size={ 20 } weight={ 600 } lineHeight="28px">
						{ bindLastWords( announcement.headline ) }
					</Text>
					<Text lineHeight="20px">{ announcement.description }</Text>
				</VStack>
				<div className="a4a-home-feed__ctas">
					<AnnouncementCtas
						announcement={ announcement }
						primaryVariant="primary"
						{ ...actionProps }
					/>
				</div>
			</CardBody>
		</Card>
	);
}

function LaterEvent( { announcement }: { announcement: Announcement } ) {
	const date = useShortDate( announcement );
	const { url, isExternal } = announcement.primaryCta;
	return (
		<li>
			<a
				className="a4a-home-feed__event"
				href={ isSafeCtaUrl( url ) ? url : undefined }
				target={ isExternal ? '_blank' : undefined }
				rel={ isExternal ? 'noreferrer' : undefined }
			>
				<Text className="a4a-home-feed__event-date">{ date }</Text>
				<Text className="a4a-home-feed__event-title">{ announcement.headline }</Text>
			</a>
		</li>
	);
}

/** The next event in full, and the ones after it as a short list. */
function Events( { items, ...actionProps }: { items: Announcement[] } & AnnouncementActionProps ) {
	const [ next, ...later ] = items;
	return (
		<section className="a4a-home-feed__events">
			<SectionHeader level={ 3 } title={ __( 'Events' ) } />
			<NextEvent announcement={ next } { ...actionProps } />
			{ later.length > 0 && (
				<ul className="a4a-home-feed__later">
					{ later.slice( 0, 4 ).map( ( announcement ) => (
						<LaterEvent key={ announcement.id } announcement={ announcement } />
					) ) }
				</ul>
			) }
		</section>
	);
}

function Offers( { items, ...actionProps }: { items: Announcement[] } & AnnouncementActionProps ) {
	return (
		<section className="a4a-home-feed__offers">
			<SectionHeader level={ 3 } title={ __( 'Offers' ) } />
			<ul className="a4a-home-feed__offers-grid">
				{ items.map( ( announcement ) => (
					<li key={ announcement.id }>
						<Card className="a4a-home-feed__card">
							<CardPicture announcement={ announcement } />
							<CardBody className="a4a-home-feed__body">
								<VStack spacing={ 2 } justify="flex-start">
									<Text size={ 15 } weight={ 500 } lineHeight="20px">
										{ bindLastWords( announcement.headline ) }
									</Text>
									<Text lineHeight="20px">{ announcement.description }</Text>
								</VStack>
								<div className="a4a-home-feed__ctas">
									<AnnouncementCtas announcement={ announcement } { ...actionProps } />
								</div>
							</CardBody>
						</Card>
					</li>
				) ) }
			</ul>
		</section>
	);
}

/**
 * The bottom of Home, from the agency's feed: news in a scrolling row with offers under
 * it, beside the coming events. Events are the feed's events, soonest first, offers are
 * the items with an end date, and news is everything else.
 */
export default function NewsRow( {
	agencyId,
	...actionProps
}: { agencyId: number } & AnnouncementActionProps ) {
	const overrides = usePrototypeOverrides();
	const { data = NO_ANNOUNCEMENTS } = useQuery( agencyAnnouncementsQuery( agencyId ) );
	const feed = overrides.news === 'sample' ? SAMPLE_FEED : data;

	const events = feed
		.filter( ( item ) => item.type === 'event' )
		.sort( ( a, b ) => ( getDate( a )?.getTime() ?? 0 ) - ( getDate( b )?.getTime() ?? 0 ) );
	const offers = feed.filter( ( item ) => item.type !== 'event' && item.when?.kind === 'ends' );
	const news = feed.filter( ( item ) => item.type !== 'event' && item.when?.kind !== 'ends' );

	if ( ! feed.length ) {
		return null;
	}

	const hasMain = news.length > 0 || offers.length > 0;
	return (
		<div className={ hasMain && events.length ? 'a4a-home-feed has-events' : 'a4a-home-feed' }>
			{ hasMain && (
				<VStack spacing={ 8 } className="a4a-home-feed__main">
					{ news.length > 0 && <News items={ news } { ...actionProps } /> }
					{ offers.length > 0 && <Offers items={ offers } { ...actionProps } /> }
				</VStack>
			) }
			{ events.length > 0 && <Events items={ events } { ...actionProps } /> }
		</div>
	);
}
