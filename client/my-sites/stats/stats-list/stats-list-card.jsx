import page from '@automattic/calypso-router';
import { isHttpUrl } from '@automattic/calypso-url';
import {
	HorizontalBarList,
	HorizontalBarListItem,
	StatsCard,
	StatsCardAvatar,
} from '@automattic/components';
import { Icon, tag, folder } from '@wordpress/icons';
import clsx from 'clsx';
import debugFactory from 'debug';
import { localize } from 'i18n-calypso';
import { useState, useCallback } from 'react';
import titlecase from 'to-title-case';
import { gaRecordEvent } from 'calypso/lib/analytics/ga';
import OpenLink from './action-link';
import { openStatsExternalUrl } from './open-stats-external-url';
import StatsListActions from './stats-list-actions';
import StatsListCountryFlag from './stats-list-country-flag';
import StatsListVideoThumbnail from './stats-list-video-thumbnail';

const StatsListCard = ( {
	data,
	moduleType,
	showMore,
	title,
	titleNodes,
	downloadCsv,
	emptyMessage,
	loader,
	useShortLabel,
	useShortNumber,
	error,
	heroElement, // a node placed before the list
	metricLabel, // a label to use for the values on the right side of the bars - `Views` by default
	splitHeader, // instead of using a simple header containing the name of the card use additional columns and header items
	multiHeader,
	mainItemLabel,
	additionalColumns, // additional columns to be displayed next to the default `views` column
	toggleControl, // component to be placed in a split header
	className,
	usePlainCard,
	showLeftIcon,
	isLinkUnderlined,
	listItemClassName,
	overlay, // an overlay used to hide the module behind a blur overlay
	hasNoBackground,
	formatValue,
	onShowMoreClick,
} ) => {
	const moduleNameTitle = titlecase( moduleType );
	const debug = debugFactory( `calypso:stats:list:${ moduleType }` );
	const [ visibleRightItemKey, setVisibleRightItemKey ] = useState( undefined );

	const localClickHandler = ( event, listItemData ) => {
		debug( 'clickHandler' );

		if ( listItemData?.page ) {
			if ( ! isHttpUrl( listItemData.page ) ) {
				return;
			}
			gaRecordEvent( 'Stats', ` Clicked ${ moduleNameTitle } Summary Link in List` );
			// `page` is usually an in-app path, but it can be a full URL when the
			// destination lives outside the current app (e.g. Odyssey Stats in
			// wp-admin linking to the subscriber details page). Use a full page load
			// for genuinely external origins and for same-origin wp-admin URLs, which
			// are never in-app SPA routes. Other same-origin absolute URLs still use
			// the router.
			try {
				const parsedUrl = new URL( listItemData.page );
				if (
					parsedUrl.origin !== window.location.origin ||
					parsedUrl.pathname.includes( '/wp-admin/' )
				) {
					window.location.href = listItemData.page;
				} else {
					page( parsedUrl.pathname + parsedUrl.search + parsedUrl.hash );
				}
			} catch {
				// Not an absolute URL; treat as an in-app path.
				page( listItemData.page );
			}
		} else if ( listItemData?.link ) {
			// downloads component and some old search items (not all)
			if ( isHttpUrl( listItemData.link ) ) {
				gaRecordEvent( 'Stats', ` Clicked ${ moduleNameTitle } External Link in List` );
			}

			openStatsExternalUrl( listItemData.link );
		}
	};

	const toggleMobileMenu = useCallback( ( event, isVisible, key ) => {
		event.stopPropagation();
		event.preventDefault();

		if ( isVisible ) {
			setVisibleRightItemKey( undefined );
		} else {
			setVisibleRightItemKey( key );
		}
	}, [] );

	const generateRightItem = ( item, key ) => {
		const isVisible = key === visibleRightItemKey;

		return (
			<StatsListActions
				data={ item }
				moduleName={ moduleType }
				isMobileMenuVisible={ isVisible }
				inStatsListCard
				onMobileMenuClick={ ( event ) => toggleMobileMenu( event, isVisible, key ) }
			>
				{ isHttpUrl( item?.link ) && (
					<OpenLink href={ item.link } key={ `link-${ key }` } moduleName={ moduleType } />
				) }
			</StatsListActions>
		);
	};

	const getLabelIcon = ( labelIconType ) => {
		if ( labelIconType === 'folder' ) {
			return <Icon className="stats-icon" icon={ folder } size={ 22 } />;
		} else if ( labelIconType === 'tag' ) {
			return <Icon className="stats-icon" icon={ tag } size={ 22 } />;
		}
	};

	const generateLeftItem = ( item ) => {
		let leftSideItem; // undefined value avoids rendering an empty node if nothing generates the output

		// Left icon is shown for country flags, video thumbnails, avatars, and tag/category icons.
		if ( item?.countryCode ) {
			leftSideItem = <StatsListCountryFlag countryCode={ item.countryCode } />;
		} else if ( moduleType === 'videoplays' ) {
			leftSideItem = <StatsListVideoThumbnail poster={ item?.poster } />;
		} else if ( showLeftIcon && item?.icon ) {
			leftSideItem = <StatsCardAvatar url={ item?.icon } altName={ item?.label } />;
		} else if ( Array.isArray( item?.label ) ) {
			// tags without children have one item in its label array;
			// tags with children have them duplicated in this label array - chevron is added and label is constructed by concatenating items.
			if ( item?.label?.length === 1 ) {
				leftSideItem = getLabelIcon( item.label[ 0 ]?.labelIcon );
			}
			// else {} -> either unsupported icon or and an error with labels
		} else if ( item?.labelIcon ) {
			leftSideItem = getLabelIcon( item.labelIcon );
		}

		return leftSideItem;
	};

	// Search doesn't have items sorted by value when there are 'Unknown search terms' present.
	const barMaxValue = data?.length
		? Math.max( ...data.map( ( item ) => item?.value || 0 ).filter( Number.isFinite ) )
		: 0;

	return (
		<StatsCard
			title={ title }
			footerAction={
				showMore
					? {
							url: showMore?.url,
							label: showMore?.label,
							onClick: onShowMoreClick || undefined,
						}
					: undefined
			}
			emptyMessage={ emptyMessage }
			isEmpty={ ! loader && ( ! data || ! data?.length ) }
			titleNodes={ titleNodes }
			downloadCsv={ downloadCsv }
			className={ clsx( `list-${ moduleType }`, className ) }
			headerClassName={ listItemClassName }
			metricLabel={ metricLabel }
			heroElement={ heroElement }
			splitHeader={ splitHeader }
			multiHeader={ multiHeader }
			mainItemLabel={ mainItemLabel }
			additionalHeaderColumns={ additionalColumns?.header }
			toggleControl={ toggleControl }
			overlay={ overlay }
		>
			{ !! loader && loader }
			{ !! error && error }
			{ ! loader && (
				<HorizontalBarList>
					{ data?.map( ( item, index ) => {
						const leftSideItem = generateLeftItem( item );
						const isInteractive =
							isHttpUrl( item?.link ) || isHttpUrl( item?.page ) || item?.children;
						const key = item?.id ?? index; // not every item has an id

						return (
							<HorizontalBarListItem
								key={ key }
								data={ item }
								className={ listItemClassName }
								maxValue={ barMaxValue }
								hasIndicator={ item?.className?.includes( 'published' ) }
								onClick={ localClickHandler }
								leftSideItem={ leftSideItem }
								renderLeftSideItem={ ( incomingItem ) => generateLeftItem( incomingItem ) }
								renderRightSideItem={ ( incomingItem ) => generateRightItem( incomingItem, key ) }
								useShortLabel={ useShortLabel }
								useShortNumber={ useShortNumber }
								isStatic={ ! isInteractive }
								barMaxValue={ barMaxValue }
								additionalColumns={ additionalColumns?.body( item ) }
								usePlainCard={ usePlainCard }
								isLinkUnderlined={ isLinkUnderlined }
								leftGroupToggle={ item?.children && moduleType === 'tags-categories' } // tags and categories show toggle on the oposite side
								hasNoBackground={ hasNoBackground }
								formatValue={ formatValue }
							/>
						);
					} ) }
				</HorizontalBarList>
			) }
		</StatsCard>
	);
};

export default localize( StatsListCard );
