import { purchaseSiteTransferTargetsQuery, sitesQuery } from '@automattic/api-queries';
import { useHasEnTranslation } from '@automattic/i18n-utils';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { DataViews, filterSortAndPaginate } from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { DataViewsCard } from '../../../../components/dataviews-card';
import Notice from '../../../../components/notice';
import SiteIcon from '../../../../components/site-icon';
import { Text } from '../../../../components/text';
import { canManageSite } from '../../../../utils/site-permissions';
import { getSiteDisplayUrl } from '../../../../utils/site-url';
import { isSiteListedAsTarget } from '../../utils/eligibility';
import {
	SiteTransferHelpButton,
	shouldOfferSiteTransferHelp,
	useSiteTransferHelpText,
} from '../site-transfer-help-button';
import type { Purchase, Site, SiteTransferIssue } from '@automattic/api-core';
import type { Field, View } from '@wordpress/dataviews';

// Each page is checked in one request, so this must stay within SITE_TRANSFER_MAX_TARGETS.
const SITES_PER_PAGE = 10;

/**
 * Lists the sites the purchase might move to, with the reason it can't move to
 * any of them. Only the sites on the current page are checked, so an account
 * with thousands of sites costs no more than one with ten.
 *
 * A blocked site can still be picked: the review explains the blocker and
 * offers help. Sites the targets endpoint leaves out, such as holding sites,
 * are dropped from the list once a page reveals them.
 */
export function SelectTargetSite( {
	purchase,
	onSiteSelect,
}: {
	purchase: Purchase;
	onSiteSelect: ( site: Site ) => void;
} ) {
	const { recordTracksEvent } = useAnalytics();
	const hasEnTranslation = useHasEnTranslation();
	const helpText = useSiteTransferHelpText();
	const { data: allSites = [], isLoading: isLoadingSites } = useQuery( sitesQuery() );
	const [ unlistedSiteIds, setUnlistedSiteIds ] = useState< Set< number > >( () => new Set() );
	const sites = useMemo(
		() =>
			allSites.filter(
				( site ) =>
					canManageSite( site ) &&
					isSiteListedAsTarget( purchase, site ) &&
					! unlistedSiteIds.has( site.ID )
			),
		[ allSites, purchase, unlistedSiteIds ]
	);

	const [ view, setView ] = useState< View >( {
		type: 'list',
		page: 1,
		perPage: SITES_PER_PAGE,
		search: '',
		sort: { field: 'name', direction: 'asc' },
		fields: [ 'URL', 'blockers' ],
		titleField: 'name',
		mediaField: 'icon',
	} );
	const [ selection, setSelection ] = useState< string[] >( [] );

	const siteFields: Field< Site >[] = useMemo(
		() => [
			{
				id: 'icon',
				render: ( { item } ) => <SiteIcon site={ item } />,
				enableSorting: false,
			},
			{
				id: 'name',
				label: __( 'Site name' ),
				getValue: ( { item } ) => item.name ?? '',
				enableGlobalSearch: true,
			},
			{
				id: 'URL',
				label: 'URL',
				getValue: ( { item } ) => getSiteDisplayUrl( item ),
				enableGlobalSearch: true,
				render: ( { item } ) => <Text truncate>{ getSiteDisplayUrl( item ) }</Text>,
			},
		],
		[]
	);
	const { data, paginationInfo } = useMemo(
		() => filterSortAndPaginate( sites, view, siteFields ),
		[ sites, view, siteFields ]
	);
	const pageSiteIds = useMemo( () => data.map( ( site ) => site.ID ), [ data ] );

	const {
		data: targets,
		isFetching: isChecking,
		isPlaceholderData,
	} = useQuery( {
		...purchaseSiteTransferTargetsQuery( purchase.ID, pageSiteIds ),
		enabled: pageSiteIds.length > 0,
		// Sites still on the page keep their blockers while the page is checked again.
		placeholderData: keepPreviousData,
	} );

	const blockersBySiteId = useMemo( () => {
		const blockers = new Map< number, SiteTransferIssue[] >();
		for ( const target of targets?.targets ?? [] ) {
			blockers.set( target.blog_id, target.blockers );
		}
		return blockers;
	}, [ targets ] );

	const purchaseBlockers = targets?.purchase_blockers ?? [];

	// Drop the sites the endpoint left out. The page then refills from the next sites, which are checked in turn.
	useEffect( () => {
		if ( ! targets || isPlaceholderData || targets.purchase_blockers.length > 0 ) {
			return;
		}
		const checkedIds = new Set( targets.targets.map( ( target ) => target.blog_id ) );
		const leftOut = pageSiteIds.filter( ( id ) => ! checkedIds.has( id ) );
		if ( leftOut.length > 0 ) {
			setUnlistedSiteIds( ( previous ) => new Set( [ ...previous, ...leftOut ] ) );
		}
	}, [ targets, isPlaceholderData, pageSiteIds ] );

	// Each blocked site is reported once, however often its page is shown.
	const reportedSiteIds = useRef( new Set< number >() );
	const hasReportedPurchaseBlockers = useRef( false );
	useEffect( () => {
		if ( ! targets || isPlaceholderData ) {
			return;
		}

		if ( targets.purchase_blockers.length > 0 ) {
			if ( ! hasReportedPurchaseBlockers.current ) {
				hasReportedPurchaseBlockers.current = true;
				recordTracksEvent( 'calypso_purchases_site_transfer_blocked_sites_view', {
					product_slug: purchase.product_slug,
					scope: 'purchase',
					blocked_count: 0,
					blocker_codes: targets.purchase_blockers.map( ( issue ) => issue.code ).join( ',' ),
				} );
			}
			return;
		}

		const newlyBlocked = targets.targets.filter(
			( target ) => target.blockers.length > 0 && ! reportedSiteIds.current.has( target.blog_id )
		);
		if ( newlyBlocked.length === 0 ) {
			return;
		}
		newlyBlocked.forEach( ( target ) => reportedSiteIds.current.add( target.blog_id ) );
		recordTracksEvent( 'calypso_purchases_site_transfer_blocked_sites_view', {
			product_slug: purchase.product_slug,
			scope: 'site',
			blocked_count: newlyBlocked.length,
			blocker_codes: [
				...new Set(
					newlyBlocked.flatMap( ( target ) => target.blockers.map( ( issue ) => issue.code ) )
				),
			].join( ',' ),
		} );
	}, [ targets, isPlaceholderData, purchase, recordTracksEvent ] );

	const handleSelectionChange = useCallback(
		( newSelection: string[] ) => {
			setSelection( newSelection );
			const selectedSite = sites.find( ( site ) => newSelection.includes( site.ID.toString() ) );
			if ( selectedSite ) {
				onSiteSelect( selectedSite );
			}
		},
		[ sites, onSiteSelect ]
	);

	const fields: Field< Site >[] = useMemo(
		() => [
			...siteFields,
			{
				id: 'blockers',
				label: hasEnTranslation( 'Can’t move here' ) ? __( 'Can’t move here' ) : __( 'Status' ),
				enableSorting: false,
				render: ( { item } ) => {
					const blockers = blockersBySiteId.get( item.ID );
					if ( ! blockers ) {
						return isChecking ? (
							<Text variant="muted">
								{
									// translators: Shown next to a site while checking whether a subscription can move to it.
									__( 'Checking…' )
								}
							</Text>
						) : null;
					}
					return blockers.length > 0 ? (
						<Text variant="muted">{ blockers[ 0 ].message }</Text>
					) : null;
				},
			},
		],
		[ siteFields, blockersBySiteId, isChecking, hasEnTranslation ]
	);

	if ( purchaseBlockers.length > 0 ) {
		return (
			<Notice
				variant="error"
				title={ __( 'This purchase can’t be moved' ) }
				actions={
					shouldOfferSiteTransferHelp( purchaseBlockers ) && (
						<SiteTransferHelpButton purchase={ purchase } blockers={ purchaseBlockers } />
					)
				}
			>
				{ purchaseBlockers.map( ( issue ) => (
					<Text as="p" key={ issue.code }>
						{ issue.message }
					</Text>
				) ) }
				{ helpText && shouldOfferSiteTransferHelp( purchaseBlockers ) && (
					<Text as="p">{ helpText }</Text>
				) }
			</Notice>
		);
	}

	const getEmptyStateMessage = () => {
		if ( isLoadingSites ) {
			return __( 'Loading sites…' );
		}
		if ( view.search ) {
			return __( 'No sites found' );
		}
		return __( 'No sites' );
	};

	return (
		<DataViewsCard className="move-purchase__select-site">
			<DataViews
				data={ data }
				fields={ fields }
				view={ view }
				paginationInfo={ paginationInfo }
				getItemId={ ( site: Site ) => site.ID.toString() }
				defaultLayouts={ { list: {} } }
				onChangeView={ ( newView ) => {
					// A site picked and then cancelled should not stay highlighted on another page.
					if ( newView.page !== view.page || newView.search !== view.search ) {
						setSelection( [] );
					}
					setView( newView );
				} }
				selection={ selection }
				onChangeSelection={ handleSelectionChange }
				empty={ <p>{ getEmptyStateMessage() }</p> }
			>
				<Stack gap="sm" align="flex-start" justify="flex-start" className="dataviews__view-actions">
					<DataViews.Search />
				</Stack>
				<DataViews.Layout />
				<DataViews.Footer />
			</DataViews>
		</DataViewsCard>
	);
}
