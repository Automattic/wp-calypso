import { Button } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { useMemo, useState } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import Main from 'calypso/components/main';
import { useDispatch } from 'calypso/state';
import { recordReaderTracksEvent } from 'calypso/state/reader/analytics/actions';
import { useNetworkSnapshot } from './use-snapshot';
import type { NetworkSite, NetworkSnapshot } from './types';

import './style.scss';

const formatNumber = ( value: number ) => new Intl.NumberFormat( 'en' ).format( value );

const MAP_RADIUS = 2600;

function MiniMap( { snapshot, paused }: { snapshot: NetworkSnapshot; paused: boolean } ) {
	const translate = useTranslate();
	const reduceMotion =
		typeof window !== 'undefined' &&
		!! window.matchMedia?.( '(prefers-reduced-motion: reduce)' ).matches;
	const still = reduceMotion || paused;

	const map = useMemo( () => {
		const hubs = Object.values( snapshot.hubs );
		let best: [ number[], number[] ] | null = null;
		let bestDistance = Infinity;
		for ( let i = 0; i < hubs.length; i++ ) {
			for ( let j = i + 1; j < hubs.length; j++ ) {
				const distance = Math.hypot(
					hubs[ i ][ 0 ] - hubs[ j ][ 0 ],
					hubs[ i ][ 1 ] - hubs[ j ][ 1 ]
				);
				if ( distance < bestDistance ) {
					bestDistance = distance;
					best = [ hubs[ i ], hubs[ j ] ];
				}
			}
		}
		const cx = best ? ( best[ 0 ][ 0 ] + best[ 1 ][ 0 ] ) / 2 : 0;
		const cy = best ? ( best[ 0 ][ 1 ] + best[ 1 ][ 1 ] ) / 2 : 0;

		const nodes = snapshot.sites
			.filter( ( site ) => Math.hypot( site.x - cx, site.y - cy ) < MAP_RADIUS )
			.sort( ( a, b ) => ( b.followers ?? 0 ) - ( a.followers ?? 0 ) )
			.slice( 0, 520 );
		const byId = new Map( nodes.map( ( site ) => [ site.id, site ] ) );
		const edges: Array< { key: string; a: NetworkSite; b: NetworkSite } > = [];
		const seen = new Set< string >();
		for ( const site of nodes ) {
			for ( const id of site.links.slice( 0, 4 ) ) {
				const other = byId.get( id );
				const key = site.id < id ? `${ site.id }-${ id }` : `${ id }-${ site.id }`;
				if ( other && ! seen.has( key ) ) {
					seen.add( key );
					edges.push( { key, a: site, b: other } );
				}
			}
		}
		const featured = nodes.filter( ( site ) => site.icon ).slice( 0, 26 );
		const blaze = edges.find(
			( edge ) => featured.includes( edge.a ) || featured.includes( edge.b )
		);
		return { cx, cy, nodes, edges, featured, blaze };
	}, [ snapshot ] );

	const { cx, cy, nodes, edges, featured, blaze } = map;
	const isFeatured = new Set( featured.map( ( site ) => site.id ) );

	return (
		<svg
			className={
				paused ? 'discover-network-landing__map is-paused' : 'discover-network-landing__map'
			}
			viewBox={ `${ cx - MAP_RADIUS * 2.6 * 0.6 } ${ cy - MAP_RADIUS } ${ MAP_RADIUS * 2.6 } ${ MAP_RADIUS * 2 }` }
			preserveAspectRatio="xMidYMid slice"
			role="img"
			aria-label={ translate( 'A map of connected WordPress.com sites' ) }
		>
			<defs>
				<clipPath id="discover-network-landing-avatar" clipPathUnits="objectBoundingBox">
					<circle cx="0.5" cy="0.5" r="0.5" />
				</clipPath>
			</defs>
			<g className="discover-network-landing__edges">
				{ edges.map( ( { key, a, b } ) => (
					<line key={ key } x1={ a.x } y1={ a.y } x2={ b.x } y2={ b.y } />
				) ) }
			</g>
			{ ! still &&
				edges
					.filter( ( _edge, i ) => i % Math.max( 1, Math.floor( edges.length / 60 ) ) === 0 )
					.map( ( { key, a, b }, i ) => (
						<circle key={ `t-${ key }` } r={ 16 } className="discover-network-landing__traffic">
							<animateMotion
								dur={ `${ 3 + ( i % 5 ) }s` }
								begin={ `-${ i % 6 }s` }
								repeatCount="indefinite"
								path={ `M ${ a.x } ${ a.y } L ${ b.x } ${ b.y }` }
							/>
						</circle>
					) ) }
			{ blaze && (
				<g className="discover-network-landing__blaze">
					<line x1={ blaze.a.x } y1={ blaze.a.y } x2={ blaze.b.x } y2={ blaze.b.y } />
					{ ! still &&
						[ 0, 1, 2 ].map( ( n ) => (
							<circle key={ n } r={ 22 }>
								<animateMotion
									dur="2.2s"
									begin={ `-${ n * 0.7 }s` }
									repeatCount="indefinite"
									path={ `M ${ blaze.a.x } ${ blaze.a.y } L ${ blaze.b.x } ${ blaze.b.y }` }
								/>
							</circle>
						) ) }
				</g>
			) }
			<g className="discover-network-landing__dots">
				{ nodes
					.filter( ( site ) => ! isFeatured.has( site.id ) )
					.map( ( site ) => (
						<circle key={ site.id } cx={ site.x } cy={ site.y } r={ 24 } />
					) ) }
			</g>
			{ featured.map( ( site ) => (
				<g key={ site.id } transform={ `translate(${ site.x } ${ site.y })` }>
					<circle r={ 64 } className="discover-network-landing__ring" />
					{ site.icon && (
						<image
							href={ site.icon }
							x={ -57 }
							y={ -57 }
							width={ 114 }
							height={ 114 }
							clipPath="url(#discover-network-landing-avatar)"
						/>
					) }
				</g>
			) ) }
		</svg>
	);
}

export function JoinNetwork() {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const { data } = useNetworkSnapshot();

	const track = ( action: string ) =>
		dispatch(
			recordReaderTracksEvent( 'calypso_reader_discover_network_cta_clicked', {
				action,
				source: 'landing',
			} )
		);

	const benefits = [
		{
			title: translate( 'Be found by related sites' ),
			body: translate(
				'Your site is placed next to others writing about your topics, so their readers can find you.'
			),
		},
		{
			title: translate( 'Grow your followers' ),
			body: translate(
				'Readers follow you from Discover and the Reader with one click, with no extra setup.'
			),
		},
		{
			title: translate( 'Get recommended' ),
			body: translate(
				'The more related sites link to and recommend you, the more visible you become across the network.'
			),
		},
		{
			title: translate( 'Boost your best posts' ),
			body: translate(
				'Promote your content across the network with Blaze, with a free allowance every month.'
			),
		},
	];

	const topicCounts = useMemo( () => {
		const counts = new Map< string, number >();
		for ( const site of data?.sites ?? [] ) {
			for ( const cat of site.cats ) {
				counts.set( cat, ( counts.get( cat ) ?? 0 ) + 1 );
			}
		}
		return [ ...counts ]
			.map( ( [ name, count ] ) => ( { name, count } ) )
			.sort( ( a, b ) => b.count - a.count );
	}, [ data ] );

	const [ isPaused, setIsPaused ] = useState( false );

	const followers =
		data?.sites.reduce( ( total, site ) => total + ( site.followers ?? 0 ), 0 ) ?? 0;

	return (
		<Main fullWidthLayout className="discover-network-landing">
			<DocumentHead title={ translate( 'Join the WordPress.com network' ) } />
			<section className="discover-network-landing__hero">
				{ data && <MiniMap snapshot={ data } paused={ isPaused } /> }
				<div className="discover-network-landing__hero-copy">
					<h1>
						{ translate( 'Get found by readers who already care about what you\u00A0write' ) }
					</h1>
					<p className="discover-network-landing__lede">
						{ translate(
							'Plug your site into the WordPress.com network. Every site on it is connected to others who write about the same things, and readers follow pathways from one site to the next, so your writing reaches people who are already looking for\u00A0it.'
						) }
					</p>
					<div className="discover-network-landing__actions">
						<Button
							variant="primary"
							__next40pxDefaultSize
							href="/setup/site-migration"
							onClick={ () => track( 'migrate' ) }
						>
							{ translate( 'Move your site to WordPress.com' ) }
						</Button>
						<Button
							variant="secondary"
							__next40pxDefaultSize
							href="/start"
							onClick={ () => track( 'signup' ) }
						>
							{ translate( 'Start a new site' ) }
						</Button>
						<Button
							variant="link"
							__next40pxDefaultSize
							href="/discover-our-network"
							onClick={ () => track( 'explore' ) }
						>
							{ translate( 'Explore the network' ) }
						</Button>
					</div>
					{ data && (
						<div className="discover-network-landing__stats">
							<div>
								<strong>{ formatNumber( data.sites.length ) }</strong>
								<span>{ translate( 'sites on the map' ) }</span>
							</div>
							<div>
								<strong>{ formatNumber( data.categories.length ) }</strong>
								<span>{ translate( 'topics' ) }</span>
							</div>
							{ followers > 0 && (
								<div>
									<strong>{ formatNumber( followers ) }</strong>
									<span>{ translate( 'followers across them' ) }</span>
								</div>
							) }
						</div>
					) }
				</div>
				{ data && (
					<Button
						className="discover-network-landing__pause"
						variant="secondary"
						size="compact"
						__next40pxDefaultSize
						aria-pressed={ isPaused }
						onClick={ () => setIsPaused( ! isPaused ) }
					>
						{ isPaused ? translate( 'Play motion' ) : translate( 'Pause motion' ) }
					</Button>
				) }
			</section>

			<section>
				<h2>{ translate( 'What being in the network does for you' ) }</h2>
				<div className="discover-network-landing__grid">
					{ benefits.map( ( benefit, index ) => (
						<div key={ benefit.title } className="discover-network-landing__card">
							<div className="discover-network-landing__avatars">
								{ ( data?.sites ?? [] )
									.filter( ( site ) => site.icon )
									.slice( index * 5, index * 5 + 5 )
									.map( ( site ) => (
										<img key={ site.id } src={ site.icon ?? '' } alt="" loading="lazy" />
									) ) }
							</div>
							<h3>{ benefit.title }</h3>
							<p>{ benefit.body }</p>
						</div>
					) ) }
				</div>
			</section>

			{ data && (
				<section>
					<h2>{ translate( 'Writing about everything' ) }</h2>
					<p className="discover-network-landing__lede">
						{ translate(
							'Sites on the network cover every topic, so there is a community for yours.'
						) }
					</p>
					<ul className="discover-network-landing__topics">
						{ topicCounts.map( ( topic ) => (
							<li key={ topic.name }>
								<span>{ topic.name }</span>
								<strong>{ formatNumber( topic.count ) }</strong>
							</li>
						) ) }
					</ul>
				</section>
			) }

			<section>
				<h2>{ translate( 'Hosted on WordPress.com, fully connected' ) }</h2>
				<p className="discover-network-landing__lede">
					{ translate(
						'You can connect a site hosted elsewhere with Jetpack, but sites hosted on WordPress.com are part of the network by default and get every network benefit.'
					) }
				</p>
				<ol className="discover-network-landing__steps">
					<li>
						<strong>{ translate( 'Bring your site' ) }</strong>
						<span>{ translate( 'Move your existing site over, or start a new one.' ) }</span>
					</li>
					<li>
						<strong>{ translate( 'Find your place' ) }</strong>
						<span>
							{ translate(
								'Your site appears on the map, grouped with the topics you write about.'
							) }
						</span>
					</li>
					<li>
						<strong>{ translate( 'Get discovered' ) }</strong>
						<span>
							{ translate( 'Readers and related sites start finding and following you.' ) }
						</span>
					</li>
				</ol>
			</section>

			<section className="discover-network-landing__final">
				<h2>{ translate( 'Find your place on the map' ) }</h2>
				<p>{ translate( 'Join WordPress.com and plug into the network.' ) }</p>
				<div className="discover-network-landing__actions">
					<Button
						variant="primary"
						__next40pxDefaultSize
						href="/setup/site-migration"
						onClick={ () => track( 'migrate_footer' ) }
					>
						{ translate( 'Move your site to WordPress.com' ) }
					</Button>
					<Button
						variant="secondary"
						__next40pxDefaultSize
						href="/start"
						onClick={ () => track( 'signup_footer' ) }
					>
						{ translate( 'Start a new site' ) }
					</Button>
				</div>
			</section>
		</Main>
	);
}
