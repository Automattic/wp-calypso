import { useLocale } from '@automattic/i18n-utils';
import { formatNumber } from '@automattic/number-formatters';
import { __experimentalVStack as VStack, Button } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Badge } from '@wordpress/ui';
import { ButtonStack } from '../../../components/button-stack';
import RouterLinkButton from '../../../components/router-link-button';
import { Text } from '../../../components/text';
import { formatDate, getCalendarDaysUntil, parseYmdLocal } from '../../../utils/datetime';
import { isWebUrl } from '../../../utils/is-web-url';
import { isDashboardPath } from '../../../utils/link';
import { getUrlOnOrigins, isRelativeUrl } from '../../../utils/url';
import NewTabLabel from '../../components/new-tab-label';
import { ANNOUNCEMENT_LOGOS } from './announcements';
import type { Announcement, AnnouncementCta } from './announcements';
import type { RecordTracksEvent } from '../../tiers/types';

/** The page showing the announcements, sent with their Tracks events. */
export type AnnouncementPlacement = 'overview' | 'hosting' | 'products';

export interface AnnouncementActionProps {
	shouldUseRouterLink?: boolean;
	recordTracksEvent?: RecordTracksEvent;
	/** Maps a CTA's dashboard path to the page of the app rendering the card. */
	getCtaUrl?: ( url: string ) => string;
	placement?: AnnouncementPlacement;
	/** Leaves out the primary CTA, for a page that already shows what it leads to. */
	hidePrimaryCta?: boolean;
}

/**
 * Joins the last two words with a no-break space, so marketing copy of any
 * length never ends a line on a single word.
 */
export function bindLastWords( text: string, count = 2 ) {
	const words = text.split( ' ' );
	if ( words.length <= count ) {
		return text;
	}
	return [ ...words.slice( 0, -count ), words.slice( -count ).join( '\u00a0' ) ].join( ' ' );
}

export function AnnouncementLogo( {
	announcement,
	size,
}: {
	announcement: Announcement;
	size: number;
} ) {
	return <AnnouncementLogoImage logo={ announcement.logo } size={ size } />;
}

export function AnnouncementLogoImage( {
	logo,
	size,
}: {
	logo: Announcement[ 'logo' ];
	size: number;
} ) {
	// The API can gain a logo option before the dashboard ships its image.
	const { src, alt } = ANNOUNCEMENT_LOGOS[ logo ] ?? ANNOUNCEMENT_LOGOS.automattic;
	return (
		<img
			className="a4a-news-logo"
			src={ src }
			alt={ alt }
			width={ size }
			height={ size }
			style={ { width: size, height: size } }
		/>
	);
}

// Announcements have no date of their own; for two weeks after they start they read as new.
const NEW_FOR_DAYS = 14;

/**
 * The date column: when an event happens (and how soon), when an offer ends, or a
 * New badge for an announcement in its first two weeks.
 */
export function AnnouncementDate( { announcement }: { announcement: Announcement } ) {
	const locale = useLocale();
	const { when } = announcement;
	const date = when ? ( parseYmdLocal( when.date ) ?? new Date( when.date ) ) : null;
	if ( ! when || ! date || isNaN( date.getTime() ) ) {
		return null;
	}
	const days = getCalendarDaysUntil( date );
	if ( when.kind === 'started' ) {
		return days > -NEW_FOR_DAYS ? (
			<span className="a4a-news-date">
				<Badge intent="informational">{ __( 'New' ) }</Badge>
			</span>
		) : null;
	}
	const label = formatDate( date, locale, { month: 'short', day: 'numeric' } );
	let note = '';
	if ( when.kind === 'event' ) {
		if ( days <= 0 ) {
			note = __( 'Today' );
		} else if ( days === 1 ) {
			note = __( 'Tomorrow' );
		} else {
			/* translators: %s is the number of days until the event */
			note = sprintf( _n( 'In %s day', 'In %s days', days ), formatNumber( days ) );
		}
	} else if ( when.kind === 'ends' ) {
		note = __( 'Offer ends' );
	}
	return (
		<span className="a4a-news-date">
			<Text size={ 13 } weight={ 500 } lineHeight="20px">
				{ label }
			</Text>
			{ note && (
				<Text variant="muted" size={ 12 } lineHeight="16px">
					{ note }
				</Text>
			) }
		</span>
	);
}

export function AnnouncementEyebrow( { children }: { children: string } ) {
	return (
		<Text variant="muted" size={ 11 } weight={ 500 } lineHeight="16px" upperCase>
			{ bindLastWords( children ) }
		</Text>
	);
}

/** Descriptions keep their line breaks, so a blank line starts a new paragraph. */
export function AnnouncementDescription( { announcement }: { announcement: Announcement } ) {
	const paragraphs = announcement.description
		.split( /\n\s*\n/ )
		.map( ( paragraph ) => paragraph.replace( /\s+/g, ' ' ).trim() )
		.filter( Boolean );
	return (
		<VStack spacing={ 2 }>
			{ paragraphs.map( ( paragraph, index ) => (
				<Text key={ index } as="p" size={ 13 } lineHeight="20px">
					{ bindLastWords( paragraph ) }
				</Text>
			) ) }
		</VStack>
	);
}

function trackCta(
	recordTracksEvent: RecordTracksEvent | undefined,
	placement: AnnouncementPlacement,
	announcement: Announcement,
	cta: AnnouncementCta,
	ctaId: 'primary' | 'secondary'
) {
	recordTracksEvent?.( 'calypso_a4a_overview_event_cta_click', {
		placement,
		announcement_id: announcement.id,
		announcement_type: announcement.type,
		cta_id: ctaId,
		cta_url: cta.url,
		cta_label: cta.label,
		cta_is_external: cta.isExternal === true,
	} );
}

function CtaButton( {
	cta,
	variant,
	onClick,
	shouldUseRouterLink,
}: {
	cta: AnnouncementCta;
	variant: 'primary' | 'secondary' | 'tertiary' | 'link';
	onClick: () => void;
	shouldUseRouterLink?: boolean;
} ) {
	const isMobileViewport = useViewportMatch( 'mobile', '<' );
	const buttonProps = {
		__next40pxDefaultSize: true,
		size: 'compact' as const,
		variant,
		style: isMobileViewport ? { width: '100%', justifyContent: 'center' } : undefined,
		onClick,
	};
	if ( shouldUseRouterLink && ! cta.isExternal && isDashboardPath( cta.url ) ) {
		return (
			<RouterLinkButton { ...buttonProps } to={ cta.url }>
				{ cta.label }
			</RouterLinkButton>
		);
	}
	return (
		<Button
			{ ...buttonProps }
			href={ cta.url }
			target={ cta.isExternal ? '_blank' : undefined }
			rel={ cta.isExternal ? 'noreferrer' : undefined }
		>
			{ cta.isExternal ? <NewTabLabel>{ cta.label }</NewTabLabel> : cta.label }
		</Button>
	);
}

/**
 * CTA URLs come from marketing content, so only web links and paths on this site become
 * buttons; anything else, such as a `javascript:` URL or `//other-site`, is dropped.
 */
export function isSafeCtaUrl( url: string ) {
	return isRelativeUrl( url )
		? !! getUrlOnOrigins( url, [ window.location.origin ], window.location.href )
		: isWebUrl( url );
}

/**
 * The open item's actions: secondary, then tertiary, so the Overview keeps one primary
 * button (Schedule a check-in) and the news never competes with it.
 */
export function AnnouncementCtas( {
	announcement,
	shouldUseRouterLink = true,
	recordTracksEvent,
	getCtaUrl,
	placement = 'overview',
	hidePrimaryCta = false,
	primaryVariant = 'secondary',
}: {
	announcement: Announcement;
	/** How strong the main button is: secondary unless the card asks for more or less. */
	primaryVariant?: 'primary' | 'secondary' | 'tertiary' | 'link';
} & AnnouncementActionProps ) {
	const { primaryCta, secondaryCta } = announcement;
	const resolveCta = ( cta: AnnouncementCta ) =>
		getCtaUrl && ! cta.isExternal ? { ...cta, url: getCtaUrl( cta.url ) } : cta;
	const showPrimary = ! hidePrimaryCta && isSafeCtaUrl( primaryCta.url );
	const showSecondary = !! secondaryCta && isSafeCtaUrl( secondaryCta.url );
	if ( ! showPrimary && ! showSecondary ) {
		return null;
	}
	return (
		<ButtonStack justify="flex-start" wrap>
			{ showPrimary && (
				<CtaButton
					cta={ resolveCta( primaryCta ) }
					variant={ primaryVariant }
					shouldUseRouterLink={ shouldUseRouterLink }
					onClick={ () =>
						trackCta( recordTracksEvent, placement, announcement, primaryCta, 'primary' )
					}
				/>
			) }
			{ showSecondary && secondaryCta && (
				<CtaButton
					cta={ resolveCta( secondaryCta ) }
					variant="tertiary"
					shouldUseRouterLink={ shouldUseRouterLink }
					onClick={ () =>
						trackCta( recordTracksEvent, placement, announcement, secondaryCta, 'secondary' )
					}
				/>
			) }
		</ButtonStack>
	);
}
