/**
 * @vitest-environment jsdom
 */

import { siteHourlyViewsQuery } from '@automattic/api-queries';
import { Omnibar, buildOmnibarNodesFromAdminBarNodes } from '@automattic/omnibar';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import { saveChartType, type ChartType } from 'calypso/lib/stats-chart-type';
import { render } from '../../../../test-utils';
import { createStatsSparklineNodeBuilder } from '../index';
import type { AdminBarNode } from '@automattic/omnibar';

const siteId = 1;

const statsNode = {
	id: 'stats',
	title:
		"<div><img fetchpriority='low' loading='lazy' decoding='async' src='/wp-includes/charts/admin-bar-hours-scale.php?blog=1' srcset='/wp-includes/charts/admin-bar-hours-scale.php?blog=1 1x, /wp-includes/charts/admin-bar-hours-scale-2x.php?blog=1 2x' width='112' height='24' alt='Stats' title='Views over 48 hours. Click for more Stats.'></div>",
	parent: false,
	href: 'https://test-site.wordpress.com/wp-admin/admin.php?page=stats#!/stats/day/1',
	group: false,
	meta: {
		menu_title: 'Stats',
	},
} as AdminBarNode;

function mockHourlyViews( status: number, body?: object ) {
	return nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.1/sites/${ siteId }/stats/visits` )
		.query( true )
		.reply( status, body );
}

const dailyChart = {
	days: 7,
	url: 'https://test-site.wordpress.com/wp-admin/admin.php?page=stats&range=7',
};

const dailyStatsNode = {
	...statsNode,
	title: '<span id="jetpack-stats-admin-bar-chart"></span><span>Stats</span>',
	meta: {
		menu_title: 'Stats',
		class: 'menupop',
		jetpack_stats_chart: dailyChart,
	},
} as AdminBarNode;

// Stands in for the app's resolver, so a link that skips it keeps the site's URL.
const resolveHref = ( href: string ) => href.replace( 'https://test-site.wordpress.com', '' );

function mockDailyVisits( status: number, body?: object ) {
	return nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.1/sites/${ siteId }/stats/visits` )
		.query( { unit: 'day', quantity: 7, stat_fields: 'views,visitors' } )
		.reply( status, body );
}

function StatsSparklineNodeOmnibar( { node = statsNode }: { node?: AdminBarNode } ) {
	const { siteNodes } = buildOmnibarNodesFromAdminBarNodes( [ node ], {
		stats: createStatsSparklineNodeBuilder( { siteId, resolveHref } ),
	} );
	return <Omnibar nodes={ { site: { id: 'site-name', title: 'Test Site' }, siteNodes } } />;
}

describe( '<Omnibar> stats sparkline node', () => {
	test( 'shows the node', async () => {
		mockHourlyViews( 200, {
			data: [
				[ '2026-10-01 00:00:00', 3 ],
				[ '2026-10-01 01:00:00', 7 ],
			],
		} );

		render( <StatsSparklineNodeOmnibar /> );

		const toolbar = screen.getByRole( 'navigation', { name: 'Toolbar' } );
		const statsSparklineNode = await within( toolbar ).findByRole( 'button', {
			name: 'Views over 48 hours. Click for more Stats.',
		} );
		expect( statsSparklineNode ).toHaveAttribute( 'href', statsNode.href );
		// The chart labels its peak with the highest hourly views.
		expect( within( statsSparklineNode ).getByText( '7' ) ).toBeVisible();
	} );

	test( 'hides the node when the views fail to load', async () => {
		mockHourlyViews( 500 );
		vi.spyOn( console, 'error' ).mockImplementation( () => {} );

		const { queryClient } = render( <StatsSparklineNodeOmnibar /> );

		const toolbar = screen.getByRole( 'navigation', { name: 'Toolbar' } );
		await waitFor( () =>
			expect( queryClient.getQueryState( siteHourlyViewsQuery( siteId ).queryKey )?.status ).toBe(
				'error'
			)
		);
		expect(
			within( toolbar ).queryByRole( 'button', {
				name: 'Views over 48 hours. Click for more Stats.',
			} )
		).not.toBeInTheDocument();
	} );

	test( 'shows the days the site asks for, with a panel', async () => {
		mockDailyVisits( 200, {
			fields: [ 'period', 'views', 'visitors' ],
			data: [
				[ '2026-12-03', 100, 5 ],
				[ '2026-12-04', 200, 5 ],
				[ '2026-12-05', 300, 5 ],
				[ '2026-12-06', 400, 5 ],
				[ '2026-12-07', 100, 5 ],
				[ '2026-12-08', 100, 5 ],
				[ '2026-12-09', 34, 5 ],
			],
		} );
		const user = userEvent.setup();

		render( <StatsSparklineNodeOmnibar node={ dailyStatsNode } /> );

		const toolbar = screen.getByRole( 'navigation', { name: 'Toolbar' } );
		const trigger = await within( toolbar ).findByRole( 'button', {
			name: 'Stats for the last 7 days',
		} );
		expect( trigger ).toHaveAttribute( 'href', statsNode.href );
		// The chart replaces the Stats text once the days load.
		await waitFor( () => expect( within( trigger ).getByText( 'Stats' ) ).not.toBeVisible() );

		await user.hover( trigger );

		expect( await screen.findByText( 'Last 7 days' ) ).toBeVisible();
		await screen.findByText( '1.2K' );
		expect( screen.getAllByRole( 'term' ).map( ( term ) => term.textContent ) ).toEqual( [
			'Views',
			'Visitors',
		] );
		expect( screen.getAllByRole( 'definition' ).map( ( value ) => value.textContent ) ).toEqual( [
			'1.2K',
			'35',
		] );
		expect( screen.getByRole( 'menuitem', { name: 'View all stats' } ) ).toHaveAttribute(
			'href',
			'/wp-admin/admin.php?page=stats&range=7'
		);
	} );

	test.each( [
		[ 'line', 'line', 'path', 'rect', '.omnibar__stats-panel-line path' ],
		[ 'bar', 'bar', 'rect', 'path', '.omnibar__stats-panel-bar' ],
		[ 'no saved', null, 'rect', 'path', '.omnibar__stats-panel-bar' ],
	] )(
		'draws the days as Stats does with a %s chart type',
		async ( _, saved, shape, otherShape, panelShape ) => {
			const user = userEvent.setup();
			localStorage.clear();
			if ( saved ) {
				saveChartType( siteId, saved as ChartType );
			}
			mockDailyVisits( 200, {
				fields: [ 'period', 'views', 'visitors' ],
				data: [
					[ '2026-12-08', 100, 5 ],
					[ '2026-12-09', 34, 5 ],
				],
			} );

			const { container } = render( <StatsSparklineNodeOmnibar node={ dailyStatsNode } /> );

			const toolbar = screen.getByRole( 'navigation', { name: 'Toolbar' } );
			const trigger = await within( toolbar ).findByRole( 'button', {
				name: 'Stats for the last 7 days',
			} );
			await waitFor( () => expect( within( trigger ).getByText( 'Stats' ) ).not.toBeVisible() );
			const chart = container.querySelector( 'svg.omnibar__stats-trend' );
			expect( chart?.querySelector( `${ shape }:not([d=""])` ) ).toBeInTheDocument();
			expect( chart?.querySelector( otherShape ) ).not.toBeInTheDocument();

			await user.hover( trigger );
			await screen.findByText( 'Last 7 days' );
			expect(
				document.querySelector( `.omnibar__stats-panel-bars ${ panelShape }` )
			).toBeInTheDocument();
		}
	);

	test( 'follows a chart type switch on the Stats page without a reload', async () => {
		localStorage.clear();
		mockDailyVisits( 200, {
			fields: [ 'period', 'views', 'visitors' ],
			data: [
				[ '2026-12-08', 100, 5 ],
				[ '2026-12-09', 34, 5 ],
			],
		} );
		const { container } = render( <StatsSparklineNodeOmnibar node={ dailyStatsNode } /> );
		await waitFor( () =>
			expect( container.querySelector( 'svg.omnibar__stats-trend rect' ) ).toBeInTheDocument()
		);

		act( () => saveChartType( siteId, 'line' ) );

		expect( container.querySelector( 'svg.omnibar__stats-trend rect' ) ).not.toBeInTheDocument();
		localStorage.clear();
	} );

	test( 'keeps the Stats entry and its link when the days fail to load', async () => {
		const firstLoad = mockDailyVisits( 500 );
		const user = userEvent.setup();

		render( <StatsSparklineNodeOmnibar node={ dailyStatsNode } /> );

		const toolbar = screen.getByRole( 'navigation', { name: 'Toolbar' } );
		const trigger = within( toolbar ).getByRole( 'button', { name: 'Stats for the last 7 days' } );
		await waitFor( () => expect( firstLoad.isDone() ).toBe( true ) );
		expect( within( trigger ).getByText( 'Stats' ) ).toBeVisible();

		// Hovering mounts a second observer, which refetches a query that has no data.
		mockDailyVisits( 500 );
		await user.hover( trigger );

		await waitFor( () =>
			expect( screen.getByText( 'Stats are unavailable right now.' ) ).toBeVisible()
		);
		expect( screen.getByRole( 'menuitem', { name: 'View all stats' } ) ).toHaveAttribute(
			'href',
			'/wp-admin/admin.php?page=stats&range=7'
		);
	} );

	test.each( [
		[ 'too few days', { days: 1 } ],
		[ 'a fractional day count', { days: 7.5 } ],
		[ 'no Stats link', { url: '' } ],
	] )( 'keeps the 48-hour chart when the meta has %s', async ( _, change ) => {
		mockHourlyViews( 200, { data: [ [ '2026-10-01 00:00:00', 3 ] ] } );
		const chart = { ...dailyChart, ...change };

		render(
			<StatsSparklineNodeOmnibar
				node={
					{
						...dailyStatsNode,
						meta: { ...dailyStatsNode.meta, jetpack_stats_chart: chart },
					} as AdminBarNode
				}
			/>
		);

		const toolbar = screen.getByRole( 'navigation', { name: 'Toolbar' } );
		expect(
			await within( toolbar ).findByRole( 'button', {
				name: 'Views over 48 hours. Click for more Stats.',
			} )
		).toBeVisible();
	} );
} );
