import { Button } from '@wordpress/components';
import { chevronLeft } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSubscribedSites } from 'calypso/reader/data/site-subscriptions';
import { useFollowSite } from 'calypso/reader/data/site-subscriptions/use-follow-mutations';
import { useDispatch, useSelector } from 'calypso/state';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { recordReaderTracksEvent } from 'calypso/state/reader/analytics/actions';
import { buildIndex, buildTopics, describeNetwork } from './agent';
import { getFieldStars } from './field';
import { NetworkSitePanel } from './site-panel';
import { getVisibleSites, MAX_ZOOM, MIN_ZOOM } from './visibility';
import type { NetworkSite, NetworkSnapshot, Topic, Viewport } from './types';

import './style.scss';

const NODE_RADIUS = 22;
const MIN_SCREEN_RADIUS = 9;
const DEFAULT_SIZE = { width: 900, height: 600 };

const getHost = ( url: string ) => {
	try {
		return new URL( url ).host.toLowerCase();
	} catch {
		return url.toLowerCase();
	}
};

export function NetworkExplorer( { snapshot }: { snapshot: NetworkSnapshot } ) {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const isLoggedIn = useSelector( isUserLoggedIn );
	const subscribed = useSubscribedSites();
	const { mutate: followSite, isPending: isFollowing } = useFollowSite();

	const containerRef = useRef< HTMLDivElement >( null );
	const dragRef = useRef< { x: number; y: number; moved: boolean } | null >( null );
	const [ size, setSize ] = useState( DEFAULT_SIZE );
	const [ viewport, setViewport ] = useState< Viewport >( { x: 0, y: 0, k: 0.5 } );
	const [ selectedId, setSelectedId ] = useState< number | null >( null );
	const [ target, setTarget ] = useState< Viewport | null >( null );
	const [ isPanelOpen, setIsPanelOpen ] = useState( true );
	const [ panelMode, setPanelMode ] = useState< 'details' | 'agent' >( 'details' );
	const [ view, setView ] = useState< 'sites' | 'topics' >( 'sites' );
	const [ topic, setTopic ] = useState< Topic | null >( null );
	const hasFitted = useRef( false );

	const byId = useMemo(
		() => new Map( snapshot.sites.map( ( site ) => [ site.id, site ] ) ),
		[ snapshot ]
	);
	const followedHosts = useMemo(
		() => new Set( subscribed.map( ( item ) => getHost( item.URL ) ) ),
		[ subscribed ]
	);
	const selected = selectedId ? ( byId.get( selectedId ) ?? null ) : null;
	const bounds = useMemo( () => {
		const xs = snapshot.sites.map( ( site ) => site.x );
		const ys = snapshot.sites.map( ( site ) => site.y );
		const minX = Math.min( ...xs );
		const maxX = Math.max( ...xs );
		const minY = Math.min( ...ys );
		const maxY = Math.max( ...ys );
		return {
			cx: ( minX + maxX ) / 2,
			cy: ( minY + maxY ) / 2,
			hx: ( maxX - minX ) / 2 + 250,
			hy: ( maxY - minY ) / 2 + 250,
		};
	}, [ snapshot ] );
	const fitViewport = useCallback(
		( width: number, height: number ): Viewport => ( {
			x: bounds.cx,
			y: bounds.cy,
			k: Math.min(
				MAX_ZOOM,
				Math.max( MIN_ZOOM, Math.min( width / ( bounds.hx * 2 ), height / ( bounds.hy * 2 ) ) )
			),
		} ),
		[ bounds ]
	);
	const blaze = useMemo( () => {
		const health = snapshot.categories.find( ( name ) => name.toLowerCase() === 'health' );
		const pool = snapshot.sites.filter( ( site ) => ! health || site.cats.includes( health ) );
		const source = [ ...pool ]
			.filter( ( site ) => site.links.length > 0 )
			.sort( ( a, b ) => ( b.followers ?? 0 ) - ( a.followers ?? 0 ) )[ 0 ];
		if ( ! source ) {
			return null;
		}
		const category = health ?? source.cats[ 0 ];
		const linked = new Set( source.links );
		const audience = snapshot.sites
			.filter(
				( site ) =>
					site.id !== source.id && ( linked.has( site.id ) || site.cats.includes( category ) )
			)
			.sort( ( a, b ) => Number( linked.has( b.id ) ) - Number( linked.has( a.id ) ) )
			.slice( 0, 45 );
		const teaser = audience[ 0 ];
		return teaser ? { source, audience, category, teaser } : null;
	}, [ snapshot ] );
	const [ blazeOn, setBlazeOn ] = useState( false );
	const blazeIds = useMemo(
		() =>
			blaze ? new Set( [ blaze.source.id, ...blaze.audience.map( ( site ) => site.id ) ] ) : null,
		[ blaze ]
	);
	const [ reduceMotion ] = useState(
		() =>
			typeof window !== 'undefined' &&
			!! window.matchMedia?.( '(prefers-reduced-motion: reduce)' ).matches
	);
	const index = useMemo( () => buildIndex( snapshot ), [ snapshot ] );
	const networkSummary = useMemo( () => describeNetwork( snapshot ), [ snapshot ] );
	const topics = useMemo( () => buildTopics( snapshot ), [ snapshot ] );
	const focusIds = useMemo( () => {
		if ( topic ) {
			return new Set( topic.siteIds );
		}
		return blazeOn && blazeIds ? blazeIds : undefined;
	}, [ topic, blazeOn, blazeIds ] );

	useEffect( () => {
		const element = containerRef.current;
		if ( ! element || typeof ResizeObserver === 'undefined' ) {
			return;
		}
		const observer = new ResizeObserver( ( [ entry ] ) => {
			const { width, height } = entry.contentRect;
			if ( width && height ) {
				setSize( { width, height } );
			}
		} );
		observer.observe( element );
		return () => observer.disconnect();
	}, [] );

	useEffect( () => {
		if ( hasFitted.current || size === DEFAULT_SIZE ) {
			return;
		}
		hasFitted.current = true;
		setViewport( fitViewport( size.width, size.height ) );
	}, [ size, fitViewport ] );

	useEffect( () => {
		const element = containerRef.current;
		if ( ! element ) {
			return;
		}
		const onWheel = ( event: WheelEvent ) => {
			event.preventDefault();
			setTarget( null );
			setViewport( ( current ) => ( {
				...current,
				k: Math.min( MAX_ZOOM, Math.max( MIN_ZOOM, current.k * ( event.deltaY < 0 ? 1.1 : 0.9 ) ) ),
			} ) );
		};
		element.addEventListener( 'wheel', onWheel, { passive: false } );
		return () => element.removeEventListener( 'wheel', onWheel );
	}, [] );

	useEffect( () => {
		if ( ! target ) {
			return;
		}
		let frame = 0;
		const step = () => {
			let done = false;
			setViewport( ( current ) => {
				const dx = target.x - current.x;
				const dy = target.y - current.y;
				const dk = target.k - current.k;
				if ( Math.abs( dx ) < 1 && Math.abs( dy ) < 1 && Math.abs( dk ) < 0.01 ) {
					done = true;
					return target;
				}
				return { x: current.x + dx * 0.16, y: current.y + dy * 0.16, k: current.k + dk * 0.16 };
			} );
			if ( done ) {
				setTarget( null );
			} else {
				frame = requestAnimationFrame( step );
			}
		};
		frame = requestAnimationFrame( step );
		return () => cancelAnimationFrame( frame );
	}, [ target ] );

	const focusSite = useCallback(
		( site: NetworkSite, source: 'node' | 'pathway' ) => {
			setSelectedId( site.id );
			setIsPanelOpen( true );
			setTarget( { x: site.x, y: site.y, k: Math.max( 0.9, viewport.k ) } );
			dispatch(
				recordReaderTracksEvent( 'calypso_reader_discover_network_site_selected', {
					blog_id: site.id,
					source,
					logged_in: isLoggedIn,
				} )
			);
		},
		[ dispatch, isLoggedIn, viewport.k ]
	);

	const focusTopic = useCallback(
		( next: Topic ) => {
			setTopic( next );
			setBlazeOn( false );
			setSelectedId( null );
			setView( 'sites' );
			setIsPanelOpen( true );
			setTarget( {
				x: next.x,
				y: next.y,
				k: Math.min(
					MAX_ZOOM,
					Math.max( MIN_ZOOM, Math.min( size.width, size.height ) / ( next.extent * 2.4 ) )
				),
			} );
			dispatch(
				recordReaderTracksEvent( 'calypso_reader_discover_network_topic_selected', {
					topic: next.name,
					kind: next.kind,
					logged_in: isLoggedIn,
				} )
			);
		},
		[ dispatch, isLoggedIn, size ]
	);

	const startBlaze = () => {
		if ( ! blaze ) {
			return;
		}
		const members = [ blaze.source, ...blaze.audience ];
		const xs = members.map( ( site ) => site.x );
		const ys = members.map( ( site ) => site.y );
		const spanX = Math.max( 600, Math.max( ...xs ) - Math.min( ...xs ) );
		const spanY = Math.max( 600, Math.max( ...ys ) - Math.min( ...ys ) );
		setBlazeOn( true );
		setPanelMode( 'details' );
		setIsPanelOpen( true );
		setTopic( null );
		setSelectedId( null );
		setView( 'sites' );
		setTarget( {
			x: ( Math.max( ...xs ) + Math.min( ...xs ) ) / 2,
			y: ( Math.max( ...ys ) + Math.min( ...ys ) ) / 2,
			k: Math.min(
				MAX_ZOOM,
				Math.max(
					MIN_ZOOM,
					Math.min( size.width / ( spanX * 1.35 ), size.height / ( spanY * 1.35 ) )
				)
			),
		} );
		dispatch(
			recordReaderTracksEvent( 'calypso_reader_discover_network_blaze_clicked', {
				reach: blaze.audience.length,
			} )
		);
	};

	const resetMap = () => {
		setBlazeOn( false );
		setTopic( null );
		setSelectedId( null );
		setView( 'sites' );
		setPanelMode( 'details' );
		setTarget( fitViewport( size.width, size.height ) );
		dispatch( recordReaderTracksEvent( 'calypso_reader_discover_network_reset_clicked' ) );
	};

	const openGhost = () => {
		setSelectedId( null );
		setPanelMode( 'details' );
		setIsPanelOpen( true );
		dispatch(
			recordReaderTracksEvent( 'calypso_reader_discover_network_cta_clicked', {
				action: 'ghost_node',
			} )
		);
	};

	const showView = ( next: 'sites' | 'topics' ) => {
		setView( next );
		if ( next === 'topics' ) {
			setSelectedId( null );
			setTopic( null );
			setTarget( fitViewport( size.width, size.height ) );
		}
	};

	const onPointerDown = ( event: React.PointerEvent ) => {
		dragRef.current = { x: event.clientX, y: event.clientY, moved: false };
	};
	const onPointerMove = ( event: React.PointerEvent ) => {
		const drag = dragRef.current;
		if ( ! drag ) {
			return;
		}
		const dx = event.clientX - drag.x;
		const dy = event.clientY - drag.y;
		if ( ! drag.moved && Math.abs( dx ) + Math.abs( dy ) > 3 ) {
			drag.moved = true;
			event.currentTarget.setPointerCapture?.( event.pointerId );
		}
		if ( ! drag.moved ) {
			return;
		}
		drag.x = event.clientX;
		drag.y = event.clientY;
		setTarget( null );
		setViewport( ( current ) => ( {
			...current,
			x: current.x - dx / current.k,
			y: current.y - dy / current.k,
		} ) );
	};
	const onPointerUp = () => {
		window.setTimeout( () => {
			dragRef.current = null;
		}, 0 );
	};

	const visible = useMemo(
		() => getVisibleSites( snapshot, viewport, size.width, size.height, selected, focusIds ),
		[ snapshot, viewport, size, selected, focusIds ]
	);
	const edges = useMemo( () => {
		const seen = new Set< string >();
		const lines: Array< { key: string; a: NetworkSite; b: NetworkSite; active: boolean } > = [];
		for ( const site of visible ) {
			const outbound = selected?.id === site.id ? site.links : site.links.slice( 0, 3 );
			for ( const id of outbound ) {
				const other = byId.get( id );
				const key = [ site.id, id ].sort().join( '-' );
				if ( other && ! seen.has( key ) ) {
					seen.add( key );
					lines.push( {
						key,
						a: site,
						b: other,
						active: selected?.id === site.id || selected?.id === id,
					} );
				}
			}
		}
		return lines;
	}, [ visible, byId, selected ] );

	const suggestions = useMemo( () => {
		if ( ! isLoggedIn ) {
			return [];
		}
		const followed = snapshot.sites.filter( ( site ) => followedHosts.has( site.host ) );
		const ids = new Set< number >();
		for ( const site of followed ) {
			site.links.forEach( ( id ) => ids.add( id ) );
		}
		return [ ...ids ]
			.map( ( id ) => byId.get( id ) )
			.filter( ( site ): site is NetworkSite => !! site && ! followedHosts.has( site.host ) )
			.sort( ( a, b ) => b.likes - a.likes )
			.slice( 0, 5 );
	}, [ isLoggedIn, snapshot, followedHosts, byId ] );

	const hasPanelContent =
		! isLoggedIn ||
		!! selected ||
		!! topic ||
		blazeOn ||
		suggestions.length > 0 ||
		panelMode === 'agent';
	const nodeScale = Math.max( 1, MIN_SCREEN_RADIUS / ( NODE_RADIUS * viewport.k ) );
	let ghost = { x: bounds.cx, y: bounds.cy };
	if ( selected ) {
		ghost = { x: selected.x + 110, y: selected.y - 110 };
	} else if ( topic ) {
		ghost = { x: topic.x, y: topic.y };
	}

	const meshLines = useMemo( () => {
		const seen = new Set< string >();
		const lines: Array< { key: string; a: NetworkSite; b: NetworkSite } > = [];
		for ( const site of snapshot.sites ) {
			for ( const id of site.links.slice( 0, 3 ) ) {
				const other = byId.get( id );
				const key = site.id < id ? `${ site.id }-${ id }` : `${ id }-${ site.id }`;
				if ( other && ! seen.has( key ) ) {
					seen.add( key );
					lines.push( { key, a: site, b: other } );
				}
			}
		}
		return lines;
	}, [ snapshot, byId ] );
	const fieldStars = useMemo(
		() => getFieldStars( viewport, size.width, size.height ),
		[ viewport, size ]
	);
	const transform = `translate(${ size.width / 2 - viewport.x * viewport.k } ${
		size.height / 2 - viewport.y * viewport.k
	}) scale(${ viewport.k })`;

	return (
		<div className="discover-network">
			<div className="discover-network__stage" ref={ containerRef }>
				<svg
					className="discover-network__canvas"
					role="group"
					aria-label={ translate(
						'Interactive map of the network. Drag to pan, scroll to zoom, select a site to follow its pathways.'
					) }
					onPointerDown={ onPointerDown }
					onPointerMove={ onPointerMove }
					onPointerUp={ onPointerUp }
					onPointerCancel={ onPointerUp }
				>
					<defs>
						<clipPath id="discover-network-avatar" clipPathUnits="objectBoundingBox">
							<circle cx="0.5" cy="0.5" r="0.5" />
						</clipPath>
					</defs>
					<g transform={ transform }>
						<g className="discover-network__field" aria-hidden="true">
							{ fieldStars.map( ( star ) => (
								<g key={ star.key } opacity={ star.opacity }>
									{ star.link && (
										<line x1={ star.x } y1={ star.y } x2={ star.link.x } y2={ star.link.y } />
									) }
									<circle cx={ star.x } cy={ star.y } r={ Math.max( 4, 1.8 / viewport.k ) } />
								</g>
							) ) }
						</g>
						<g className="discover-network__mesh" aria-hidden="true">
							{ meshLines.map( ( { key, a, b } ) => (
								<line key={ key } x1={ a.x } y1={ a.y } x2={ b.x } y2={ b.y } />
							) ) }
						</g>
						{ snapshot.sites.map( ( site ) => (
							<circle
								key={ site.id }
								cx={ site.x }
								cy={ site.y }
								r={ Math.max( 5, 2.6 / viewport.k ) }
								className={
									view === 'sites' ? 'discover-network__dot is-clickable' : 'discover-network__dot'
								}
								onClick={
									view === 'sites'
										? () => ! dragRef.current?.moved && focusSite( site, 'node' )
										: undefined
								}
							/>
						) ) }
						{ view === 'topics' ? (
							<>
								{ topics.map( ( item ) => {
									const fontSize = Math.max(
										22 + Math.sqrt( item.siteIds.length ) * ( item.kind === 'category' ? 9 : 6 ),
										( item.kind === 'category' ? 15 : 12 ) / viewport.k
									);
									const label = item.kind === 'tag' ? `#${ item.name }` : item.name;
									const width = label.length * fontSize * 0.56 + fontSize * 1.2;
									return (
										<g
											key={ `${ item.kind }-${ item.name }` }
											className={ `discover-network__topic is-${ item.kind }` }
											transform={ `translate(${ item.labelX } ${ item.labelY })` }
											role="button"
											tabIndex={ 0 }
											aria-label={ label }
											onClick={ () => ! dragRef.current?.moved && focusTopic( item ) }
											onKeyDown={ ( event ) => {
												if ( event.key === 'Enter' || event.key === ' ' ) {
													event.preventDefault();
													focusTopic( item );
												}
											} }
										>
											<rect
												x={ -width / 2 }
												y={ -fontSize * 0.85 }
												width={ width }
												height={ fontSize * 1.7 }
												rx={ fontSize * 0.85 }
											/>
											<text y={ fontSize * 0.3 } style={ { fontSize } }>
												{ label }
											</text>
										</g>
									);
								} ) }
							</>
						) : (
							<>
								{ edges.map( ( { key, a, b, active } ) => (
									<line
										key={ key }
										x1={ a.x }
										y1={ a.y }
										x2={ b.x }
										y2={ b.y }
										className={
											active ? 'discover-network__edge is-active' : 'discover-network__edge'
										}
									/>
								) ) }
								{ ! reduceMotion &&
									edges.slice( 0, 30 ).map( ( { key, a, b } ) => {
										const seed = Number( key.replace( '-', '' ).slice( -4 ) ) || 1;
										return (
											<circle
												key={ `traffic-${ key }` }
												r={ Math.max( 4, 2.4 / viewport.k ) }
												className="discover-network__traffic"
											>
												<animateMotion
													dur={ `${ 4 + ( seed % 5 ) }s` }
													begin={ `-${ seed % 7 }s` }
													repeatCount="indefinite"
													path={ `M ${ a.x } ${ a.y } L ${ b.x } ${ b.y }` }
												/>
											</circle>
										);
									} ) }
								{ blaze && ! blazeOn && (
									<g className="discover-network__blaze">
										<line
											x1={ blaze.source.x }
											y1={ blaze.source.y }
											x2={ blaze.teaser.x }
											y2={ blaze.teaser.y }
										/>
										<g
											className="discover-network__blaze-pill"
											role="button"
											tabIndex={ 0 }
											aria-label={ translate( 'See a blazed post spread across the network' ) }
											onClick={ () => ! dragRef.current?.moved && startBlaze() }
											onKeyDown={ ( event ) => {
												if ( event.key === 'Enter' || event.key === ' ' ) {
													event.preventDefault();
													startBlaze();
												}
											} }
											transform={ `translate(${ ( blaze.source.x + blaze.teaser.x ) / 2 } ${
												( blaze.source.y + blaze.teaser.y ) / 2
											}) scale(${ nodeScale })` }
										>
											<rect x="-30" y="-10" width="60" height="20" rx="10" />
											<text y="4">{ translate( 'Blazed' ) }</text>
										</g>
									</g>
								) }
								{ blaze && blazeOn && (
									<g className="discover-network__blaze is-campaign">
										{ blaze.audience.map( ( site, i ) => (
											<g key={ site.id }>
												<line
													x1={ blaze.source.x }
													y1={ blaze.source.y }
													x2={ site.x }
													y2={ site.y }
												/>
												{ ! reduceMotion && (
													<circle r={ Math.max( 6, 3.5 / viewport.k ) }>
														<animateMotion
															dur={ `${ 2 + ( i % 4 ) * 0.4 }s` }
															begin={ `-${ ( i % 5 ) * 0.5 }s` }
															repeatCount="indefinite"
															path={ `M ${ blaze.source.x } ${ blaze.source.y } L ${ site.x } ${ site.y }` }
														/>
													</circle>
												) }
											</g>
										) ) }
										<g
											transform={ `translate(${ blaze.source.x } ${ blaze.source.y }) scale(${ nodeScale })` }
										>
											<circle r={ NODE_RADIUS * 2.6 } className="discover-network__blaze-halo" />
											<circle
												r={ NODE_RADIUS * 1.7 }
												className="discover-network__blaze-halo is-inner"
											/>
										</g>
									</g>
								) }
								{ visible.map( ( site ) => {
									const isSelected = site.id === selected?.id;
									const isFollowed = followedHosts.has( site.host );
									const isDimmed = !! focusIds && ! focusIds.has( site.id ) && ! isSelected;
									return (
										<g
											key={ site.id }
											className={ [
												'discover-network__node',
												isSelected ? 'is-selected' : '',
												isFollowed ? 'is-followed' : '',
												isDimmed ? 'is-dimmed' : '',
												blazeOn && blazeIds?.has( site.id ) ? 'is-blazed' : '',
											]
												.filter( Boolean )
												.join( ' ' ) }
											transform={ `translate(${ site.x } ${ site.y })` }
											role="button"
											tabIndex={ 0 }
											aria-label={ site.name }
											aria-pressed={ isSelected }
											onClick={ () => ! dragRef.current?.moved && focusSite( site, 'node' ) }
											onKeyDown={ ( event ) => {
												if ( event.key === 'Enter' || event.key === ' ' ) {
													event.preventDefault();
													focusSite( site, 'node' );
												}
											} }
										>
											<g transform={ `scale(${ nodeScale })` }>
												<circle r={ NODE_RADIUS + 3 } className="discover-network__node-ring" />
												{ site.icon ? (
													<image
														href={ site.icon }
														x={ -NODE_RADIUS }
														y={ -NODE_RADIUS }
														width={ NODE_RADIUS * 2 }
														height={ NODE_RADIUS * 2 }
														clipPath="url(#discover-network-avatar)"
													/>
												) : (
													<circle r={ NODE_RADIUS } className="discover-network__node-fill" />
												) }
												{ ( viewport.k >= 0.45 || isSelected ) && (
													<text y={ NODE_RADIUS + 16 } className="discover-network__node-label">
														{ site.name }
													</text>
												) }
											</g>
										</g>
									);
								} ) }
								{ ! isLoggedIn && (
									<g
										className="discover-network__ghost"
										transform={ `translate(${ ghost.x } ${ ghost.y })` }
										role="button"
										tabIndex={ 0 }
										aria-label={ translate( 'Where would your site sit?' ) }
										onClick={ () => ! dragRef.current?.moved && openGhost() }
										onKeyDown={ ( event ) => {
											if ( event.key === 'Enter' || event.key === ' ' ) {
												event.preventDefault();
												openGhost();
											}
										} }
									>
										<g transform={ `scale(${ nodeScale })` }>
											<circle r={ NODE_RADIUS + 3 } className="discover-network__ghost-ring" />
											<text y={ 8 } className="discover-network__ghost-plus">
												+
											</text>
											<text y={ NODE_RADIUS + 16 } className="discover-network__node-label">
												{ translate( 'Your site' ) }
											</text>
										</g>
									</g>
								) }
							</>
						) }
					</g>
				</svg>
				<div
					className="discover-network__toolbar"
					role="group"
					aria-label={ translate( 'Map view' ) }
				>
					<Button
						variant={ view === 'sites' ? 'primary' : 'secondary' }
						onClick={ () => showView( 'sites' ) }
					>
						{ translate( 'Sites' ) }
					</Button>
					<Button
						variant={ view === 'topics' ? 'primary' : 'secondary' }
						onClick={ () => showView( 'topics' ) }
					>
						{ translate( 'Topics' ) }
					</Button>
					<Button variant="tertiary" onClick={ resetMap }>
						{ translate( 'Reset map' ) }
					</Button>
					{ topic && view === 'sites' && (
						<Button variant="tertiary" onClick={ () => setTopic( null ) }>
							{ translate( '%(topic)s ✕', { args: { topic: topic.name } } ) }
						</Button>
					) }
				</div>
				{ blazeOn && blaze && (
					<div className="discover-network__blaze-chip">
						<span className="discover-network__blaze-badge">{ translate( 'Blaze' ) }</span>
						<span className="discover-network__blaze-text">
							{ translate( '%(site)s’s post is reaching %(count)d %(topic)s sites', {
								args: {
									site: blaze.source.name,
									count: blaze.audience.length,
									topic: blaze.category,
								},
							} ) }
						</span>
						<Button
							variant="secondary"
							size="compact"
							__next40pxDefaultSize
							href={ isLoggedIn ? '/advertising' : '/start' }
							onClick={ () =>
								dispatch(
									recordReaderTracksEvent( 'calypso_reader_discover_network_blaze_cta_clicked', {
										logged_in: isLoggedIn,
										source: 'chip',
									} )
								)
							}
						>
							{ isLoggedIn ? translate( 'Go to Blaze' ) : translate( 'Blaze your posts' ) }
						</Button>
					</div>
				) }
				<div className="discover-network__footer">
					<Button
						variant="secondary"
						size="compact"
						__next40pxDefaultSize
						href="/discover-our-network/agent"
					>
						{ translate( 'Agent view' ) }
					</Button>
					<span className="discover-network__hint">
						{ view === 'topics'
							? translate( '%(topics)d topics across %(total)d sites', {
									args: { topics: topics.length, total: snapshot.sites.length },
								} )
							: translate( '%(shown)d of %(total)d sites in view, and the network keeps going', {
									args: { shown: visible.length, total: snapshot.sites.length },
								} ) }
					</span>
				</div>
			</div>
			{ hasPanelContent && ! isPanelOpen && (
				<Button
					className="discover-network__panel-toggle"
					variant="primary"
					icon={ chevronLeft }
					onClick={ () => setIsPanelOpen( true ) }
				>
					{ translate( 'Show panel' ) }
				</Button>
			) }
			<NetworkSitePanel
				blaze={ blazeOn ? blaze : null }
				onBackToBlaze={ () => setSelectedId( null ) }

				isOpen={ isPanelOpen && hasPanelContent }
				mode={ panelMode }
				onModeChange={ setPanelMode }
				networkSummary={ networkSummary }
				topic={ topic }
				index={ index }
				onClose={ () => setIsPanelOpen( false ) }
				site={ selected }
				neighbours={
					selected
						? ( selected.links.map( ( id ) => byId.get( id ) ).filter( Boolean ) as NetworkSite[] )
						: []
				}
				suggestions={ suggestions }
				isLoggedIn={ isLoggedIn }
				isFollowed={ selected ? followedHosts.has( selected.host ) : false }
				isFollowing={ isFollowing }
				onFollow={ ( site ) => {
					dispatch(
						recordReaderTracksEvent( 'calypso_reader_discover_network_follow_clicked', {
							blog_id: site.id,
						} )
					);
					followSite( { feedUrl: site.url, source: 'discover-network' } );
				} }
				onSelect={ ( site ) => focusSite( site, 'pathway' ) }
				onTopic={ ( name ) => {
					const match = topics.find( ( item ) => item.name === name );
					if ( match ) {
						focusTopic( match );
					}
				} }
			/>
		</div>
	);
}
