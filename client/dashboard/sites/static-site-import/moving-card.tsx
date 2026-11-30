import { decodeStaticSiteImportPath, getStaticSiteImportStep } from '@automattic/api-core';
import {
	__experimentalHeading as Heading,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Icon, check } from '@wordpress/icons';
import clsx from 'clsx';
import { useLayoutEffect, useRef, useState } from 'react';
import { Text } from '../../components/text';
import { CollidingCardsPreview } from './colliding-cards';
import { StaticSiteImportStageProgress } from './stage-progress';
import { getSourceHost } from './use-static-site-import';
import type { StaticSiteImport, StaticSiteImportSearch } from './use-static-site-import';
import type { StaticSiteImportSession } from '@automattic/api-core';

import './style.scss';

/** Each new line rolls up into view as the last rolls out, so it's clear the move is going on. */
function RollingLine( { text, className }: { text: string; className?: string } ) {
	const [ shown, setShown ] = useState( text );
	const [ leaving, setLeaving ] = useState< string | null >( null );

	if ( text !== shown ) {
		setLeaving( shown || null );
		setShown( text );
	}

	return (
		<span role="status" className={ clsx( 'static-site-import-rolling', className ) }>
			{ /* Keyed by line, so the outgoing one keeps its node (and any page translation) as it rolls out. */ }
			{ [ leaving, shown ].map(
				( line ) =>
					line && (
						<span
							key={ line }
							aria-hidden={ line === leaving || undefined }
							className={ clsx( 'static-site-import-rolling__line', {
								'is-leaving': line === leaving,
								'is-entering': line === shown && leaving,
							} ) }
							onAnimationEnd={ line === leaving ? () => setLeaving( null ) : undefined }
						>
							{ line }
						</span>
					)
			) }
		</span>
	);
}

/**
 * A browser window onto the site being moved. Its address follows the page being copied. With the
 * source's address, two cards collide inside it until the first page is copied, then it lists the
 * pages. Without the address, it lists the pages copied, then shows capture's screenshot of the
 * home page once there is one.
 */
function SiteSnapshot( {
	sourceUrl,
	sourceHost,
	destinationHost,
	session,
	step,
}: {
	/** The address the customer gave. Its screenshot rides two colliding cards until a page is copied. */
	sourceUrl?: string;
	sourceHost: string;
	/** Shown in the address bar once the copy is being built there, when given. */
	destinationHost?: string;
	session?: StaticSiteImportSession;
	step: number;
} ) {
	const progress = session?.progress;
	// Each poll signs the link afresh. Keep the first one so the image doesn't reload every few
	// seconds, and move to the newest only if the kept one stops working.
	const latestImageUrl = session?.preview_image_url;
	const [ imageUrl, setImageUrl ] = useState( latestImageUrl );
	const [ hasLoaded, setHasLoaded ] = useState( false );
	if ( ! imageUrl && latestImageUrl ) {
		setImageUrl( latestImageUrl );
	}
	const path =
		step === 1 && progress?.current_page && ! progress.capture_stage
			? decodeStaticSiteImportPath( progress.current_page )
			: '/';
	// The pages seen copied while watching, newest first, for servers that only name the latest one.
	const [ copied, setCopied ] = useState< string[] >( [] );
	const listed = progress?.pages?.length ? progress.pages : undefined;
	const isListed = Boolean( listed );
	const pages = listed ?? copied.map( ( path ) => ( { path, captured: true } ) );
	const pagesRef = useRef< HTMLOListElement >( null );
	// Each new page pushes the list down by one row, which snaps into place.
	useLayoutEffect( () => {
		const list = pagesRef.current;
		const newest = list?.firstElementChild as HTMLElement | null;
		if (
			isListed ||
			! list ||
			! newest ||
			copied.length < 2 ||
			typeof list.animate !== 'function' ||
			window.matchMedia?.( '(prefers-reduced-motion: reduce)' ).matches
		) {
			return;
		}
		const row = newest.offsetHeight + parseFloat( getComputedStyle( list ).rowGap || '0' );
		// The rows move, not the list, so the list's fade at the bottom stays put.
		Array.from( list.children ).forEach( ( item ) =>
			item.animate( [ { transform: `translateY( -${ row }px )` }, { transform: 'none' } ], {
				duration: 500,
				easing: 'cubic-bezier( 0.34, 1.56, 0.64, 1 )',
			} )
		);
	}, [ copied.length, isListed ] );
	if ( step === 1 && progress?.current_page && ! copied.includes( progress.current_page ) ) {
		setCopied( [ progress.current_page, ...copied ] );
	}
	const isListShown =
		pages.length > 0 && ( ! sourceUrl || pages.some( ( page ) => page.captured ) );

	return (
		<figure
			className={ clsx( 'static-site-import-snapshot', {
				'is-copying': step <= 1,
				'is-building': step === 2,
				'has-image': hasLoaded,
				'has-pages': isListShown,
			} ) }
		>
			<div className="static-site-import-snapshot__bar" aria-hidden="true">
				<span className="static-site-import-snapshot__dots" />
				<span className="static-site-import-snapshot__address">
					<span className="static-site-import-snapshot__host">
						{ ( step >= 2 && destinationHost ) || sourceHost || __( 'Your site' ) }
					</span>
					<RollingLine text={ path === '/' ? '' : path } />
				</span>
			</div>
			<div className="static-site-import-snapshot__viewport">
				<div className="static-site-import-snapshot__wireframe" aria-hidden="true">
					<span />
					<span />
					<span />
					<span />
					<span />
				</div>
				{ sourceUrl && ! isListShown && <CollidingCardsPreview url={ sourceUrl } /> }
				{ isListShown && (
					<ol
						ref={ pagesRef }
						className={ clsx( 'static-site-import-snapshot__pages', { 'is-listed': isListed } ) }
						aria-hidden="true"
					>
						{ pages.map( ( { path, captured } ) => (
							<li key={ path } className={ clsx( { 'is-captured': captured } ) }>
								<Icon icon={ check } size={ 20 } />
								<span>
									{ path === '/' ? __( 'Home page' ) : decodeStaticSiteImportPath( path ) }
								</span>
							</li>
						) ) }
					</ol>
				) }
				{ imageUrl && ! sourceUrl && (
					<img
						className="static-site-import-snapshot__image"
						src={ imageUrl }
						alt={
							sourceHost
								? sprintf(
										/* translators: %s: the domain of the site being moved, e.g. example.com. */
										__( 'The home page of %s' ),
										sourceHost
									)
								: __( 'The home page of your current site' )
						}
						onLoad={ () => setHasLoaded( true ) }
						onError={ () => {
							if ( latestImageUrl && latestImageUrl !== imageUrl ) {
								setImageUrl( latestImageUrl );
							}
						} }
					/>
				) }
				{ ! sourceUrl && <span className="static-site-import-snapshot__scan" aria-hidden="true" /> }
			</div>
		</figure>
	);
}

/** A window onto the site as it's copied: two colliding cards, then the pages as they're copied. */
export function StaticSiteImportPreviewWindow( {
	siteImport,
	search,
}: {
	/** Absent until the move has started. */
	siteImport?: StaticSiteImport | null;
	search: StaticSiteImportSearch;
} ) {
	const session = siteImport?.session;

	return (
		<div className="static-site-import-preview-window">
			<SiteSnapshot
				sourceUrl={ search.from }
				sourceHost={ getSourceHost( search.from ) }
				destinationHost={ getSourceHost( session?.site_url ) }
				session={ session }
				step={ getStaticSiteImportStep( session ) }
			/>
		</div>
	);
}

/** Takes the place of the overview cards while the site is being moved. */
export function StaticSiteImportProgress( {
	siteImport,
	search,
	isPreview,
}: {
	siteImport: StaticSiteImport;
	search: StaticSiteImportSearch;
	/** The site is a preview its owner hasn't bought, rather than the site they're moving to. */
	isPreview: boolean;
} ) {
	return (
		<VStack spacing={ 12 } className="static-site-import-moving">
			<VStack spacing={ 3 } className="static-site-import-moving__header">
				<Heading level={ 2 } className="static-site-import-moving__title">
					{ __( 'Copying your site' ) }
				</Heading>
				<Text variant="muted">
					{ __( 'You can leave this page. We’ll email you when it’s done.' ) }
				</Text>
			</VStack>
			<VStack spacing={ 6 }>
				<StaticSiteImportStageProgress
					siteImport={ siteImport }
					isPreview={ isPreview }
					layout="columns"
				/>
				<StaticSiteImportPreviewWindow siteImport={ siteImport } search={ search } />
			</VStack>
		</VStack>
	);
}
