import page from '@automattic/calypso-router';
import { AddOns } from '@automattic/data-stores';
import { css, Global } from '@emotion/react';
import styled from '@emotion/styled';
import { useTranslate } from 'i18n-calypso';
import { useRef } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import QuerySitePurchases from 'calypso/components/data/query-site-purchases';
import EmptyContent from 'calypso/components/empty-content';
import Main from 'calypso/components/main';
import NavigationHeader from 'calypso/components/navigation-header';
import PageViewTracker from 'calypso/lib/analytics/page-view-tracker';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { useSelector } from 'calypso/state';
import { canCurrentUser } from 'calypso/state/selectors/can-current-user';
import getCurrentQueryArguments from 'calypso/state/selectors/get-current-query-arguments';
import { getSelectedSite } from 'calypso/state/ui/selectors';
import AddOnsGrid from './components/add-ons-grid';
import type { ReactElement } from 'react';

const globalOverrides = css`
	.is-section-add-ons {
		height: 100%;
		--color-surface-backdrop: #fdfdfd;
	}
	.layout__primary {
		height: 100%;
	}
`;

/**
 * Match Layout query:
 * Mobile (Full Width)
 */
const mobileBreakpoint = 660;

const ContainerMain = styled.div`
	min-height: 100%;
	.add-ons__main {
		.add-ons__formatted-header {
			text-align: center;
			margin-top: 100px;
			margin-bottom: 40px;

			@media screen and ( min-width: ${ mobileBreakpoint }px ) {
				margin-top: 80px;
				margin-bottom: 60px;
			}

			.formatted-header__title {
				font-size: 2rem;
			}
		}

		.add-ons__main-content {
			padding: 1em;
			@media screen and ( min-width: ${ mobileBreakpoint }px ) {
				padding: 0;
			}
		}
	}
`;

const ContentWithHeader = ( props: { children: ReactElement } ) => {
	const translate = useTranslate();

	return (
		<ContainerMain>
			<Main className="add-ons__main" wideLayout>
				<DocumentHead title={ translate( 'Add-Ons' ) } />
				<NavigationHeader
					title={ translate( 'Boost your plan with add-ons' ) }
					subtitle={ translate(
						'Expand the functionality of your WordPress.com site by enabling any of the following features.'
					) }
				/>
				<div className="add-ons__main-content">{ props.children }</div>
			</Main>
		</ContainerMain>
	);
};

const NoAccess = () => {
	const translate = useTranslate();

	return (
		<ContentWithHeader>
			<EmptyContent title={ translate( 'You are not authorized to view this page' ) } />
		</ContentWithHeader>
	);
};

const AddOnsMain = () => {
	const selectedSite = useSelector( getSelectedSite ) ?? null;
	const addOns = AddOns.useAddOns( {
		selectedSiteId: selectedSite?.ID,
		includePluginAddOns: true,
	} );
	const queryArguments = useSelector( getCurrentQueryArguments );

	const checkoutLink = AddOns.useAddOnCheckoutLink();

	const storageOnly = queryArguments?.product === 'storage';

	const canManageSite = useSelector( ( state ) => {
		if ( ! selectedSite ) {
			return;
		}

		return canCurrentUser( state, selectedSite.ID, 'manage_options' );
	} );

	// Right after an Atomic transfer, a site request can report that the owner has no
	// capabilities. NoAccess would unmount the cards and end the install that a card waits for.
	const managedSiteId = useRef< number | null >( null );
	if ( canManageSite && selectedSite ) {
		managedSiteId.current = selectedSite.ID;
	}
	const hasManagedSite = selectedSite !== null && managedSiteId.current === selectedSite.ID;

	if ( ! canManageSite && ! hasManagedSite ) {
		return <NoAccess />;
	}

	const handleActionPrimary = ( addOnSlug: string, quantity?: number ) => {
		recordTracksEvent( 'calypso_add_ons_action_primary_click', {
			add_on_slug_with_quantity: `${ addOnSlug }${ quantity ? `:${ quantity }` : '' }`,
			add_on_slug: addOnSlug,
			quantity,
		} );

		page.show( `${ checkoutLink( selectedSite?.ID ?? null, addOnSlug, quantity ) }` );
	};

	const handleActionSelected = () => {
		page.show( `/purchases/subscriptions/${ selectedSite?.slug }` );
	};

	return (
		<>
			<Global styles={ globalOverrides } />
			<QuerySitePurchases siteId={ selectedSite?.ID } />
			<PageViewTracker path="/add-ons/:site" title="Add-Ons" />
			<ContentWithHeader>
				<AddOnsGrid
					actionPrimary={ handleActionPrimary }
					actionSecondary={ handleActionSelected }
					addOns={ addOns }
					siteId={ selectedSite?.ID }
					highlightFeatured
					storageOnly={ storageOnly }
				/>
			</ContentWithHeader>
		</>
	);
};

export default AddOnsMain;
