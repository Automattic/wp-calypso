import { agencyAnnouncementsQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import {
	Button,
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { useState } from 'react';
import { Card, CardBody } from '../../../components/card';
import Grid from '../../../components/grid';
import { SectionHeader } from '../../../components/section-header';
import { Text } from '../../../components/text';
import {
	AnnouncementCtas,
	AnnouncementDate,
	AnnouncementEyebrow,
	AnnouncementLogo,
	bindLastWords,
} from '../news/announcement-parts';
import type { AnnouncementActionProps } from '../news/announcement-parts';
import type { Announcement } from '../news/announcements';

const FIRST_ROW = 3;
const NO_ANNOUNCEMENTS: Announcement[] = [];

function NewsTile( {
	announcement,
	...actionProps
}: { announcement: Announcement } & AnnouncementActionProps ) {
	return (
		<Card className="a4a-home-news-tile">
			<CardBody>
				<VStack spacing={ 3 } justify="flex-start" className="a4a-home-news-tile__body">
					<HStack spacing={ 3 } justify="flex-start" alignment="flex-start">
						<AnnouncementLogo announcement={ announcement } size={ 32 } />
						<VStack spacing={ 0 } className="a4a-news-text">
							<AnnouncementEyebrow>{ announcement.eyebrow }</AnnouncementEyebrow>
						</VStack>
						<AnnouncementDate announcement={ announcement } />
					</HStack>
					<Text size={ 13 } weight={ 500 } lineHeight="20px">
						{ bindLastWords( announcement.headline ) }
					</Text>
					<Text variant="muted" size={ 12 } lineHeight="16px">
						{ announcement.description.split( '\n' )[ 0 ] }
					</Text>
					<div className="a4a-home-news-tile__ctas">
						<AnnouncementCtas announcement={ announcement } { ...actionProps } />
					</div>
				</VStack>
			</CardBody>
		</Card>
	);
}

/**
 * News and updates as one full-width row of tiles. The first three show; the rest
 * open below on request, so the row stays one line tall by default.
 */
export default function NewsRow( {
	agencyId,
	...actionProps
}: { agencyId: number } & AnnouncementActionProps ) {
	const { data: announcements = NO_ANNOUNCEMENTS } = useQuery(
		agencyAnnouncementsQuery( agencyId )
	);
	const [ showAll, setShowAll ] = useState( false );

	if ( ! announcements.length ) {
		return null;
	}

	const visible = showAll ? announcements : announcements.slice( 0, FIRST_ROW );
	const hidden = announcements.length - FIRST_ROW;

	return (
		<VStack spacing={ 3 }>
			<HStack justify="space-between" alignment="center">
				<SectionHeader level={ 3 } title={ __( 'News and updates' ) } />
				{ hidden > 0 && (
					<Button variant="link" onClick={ () => setShowAll( ! showAll ) }>
						{ showAll
							? __( 'Show fewer' )
							: sprintf(
									/* translators: %d is how many more news items there are */
									__( 'Show all (%d)' ),
									announcements.length
								) }
					</Button>
				) }
			</HStack>
			<Grid templateColumns="repeat( auto-fit, minmax( min( 100%, 240px ), 1fr ) )" gap="md">
				{ visible.map( ( announcement ) => (
					<NewsTile key={ announcement.id } announcement={ announcement } { ...actionProps } />
				) ) }
			</Grid>
		</VStack>
	);
}
