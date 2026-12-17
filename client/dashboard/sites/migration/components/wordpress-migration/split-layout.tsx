import { WordPressLogo } from '@automattic/components/src/logos/wordpress-logo';
import { Button, __experimentalHeading as Heading } from '@wordpress/components';
import { __, isRTL } from '@wordpress/i18n';
import { chevronLeft, chevronRight } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { useEffect, useState } from 'react';
import { Text } from '../../../../components/text';

import './split-layout.scss';

const MAX_SCREENSHOT_ATTEMPTS = 8;

// The screenshot service answers with an animated placeholder until it has taken the shot, sometimes through a
// redirect, so ask again until a real image comes back, rather than leaving the placeholder up.
function SourceScreenshot( { sourceAddress }: { sourceAddress: string } ) {
	const src = `https://s0.wp.com/mshots/v1/${ encodeURIComponent(
		`https://${ sourceAddress }`
	) }?w=1140&h=675&vpw=1200&vph=800`;
	const [ attempt, setAttempt ] = useState( 0 );
	const [ isReady, setIsReady ] = useState( false );

	useEffect( () => {
		if ( isReady || attempt >= MAX_SCREENSHOT_ATTEMPTS ) {
			return;
		}
		const controller = new AbortController();
		const timeout = setTimeout(
			async () => {
				try {
					const response = await fetch( `${ src }&countToRefresh=${ attempt }`, {
						cache: 'no-cache',
						signal: controller.signal,
					} );
					if (
						response.ok &&
						! response.redirected &&
						! response.headers.get( 'content-type' )?.includes( 'gif' )
					) {
						setIsReady( true );
					} else {
						setAttempt( attempt + 1 );
					}
				} catch {
					// Left as it is: the panel is decoration, and the page works without it.
				}
			},
			attempt === 0 ? 0 : 1200
		);
		return () => {
			controller.abort();
			clearTimeout( timeout );
		};
	}, [ src, attempt, isReady ] );

	return isReady ? (
		<img
			className="wordpress-migration-split__screenshot"
			src={ `${ src }&countToRefresh=${ attempt }` }
			alt=""
		/>
	) : null;
}

/**
 * A migration step laid out as a full page: the step on the left, and on the right a framed look at the site
 * being migrated. It takes the place of the dashboard's sidebar, so it brings its own logo and way back.
 */
export function MigrationSplitLayout( {
	title,
	description,
	sourceAddress,
	back,
	topAction,
	children,
}: {
	title: React.ReactNode;
	description?: React.ReactNode;
	sourceAddress: string;
	// A way back to the step before, beside the logo.
	back?: { label: string; onClick?: () => void; href?: string; disabled?: boolean };
	// Something to offer from the corner of the page, like a way to ask for help.
	topAction?: React.ReactNode;
	children?: React.ReactNode;
} ) {
	return (
		<div className="wordpress-migration-page wordpress-migration-split">
			<div className="wordpress-migration-split__column">
				<Stack
					gap="lg"
					align="center"
					justify="flex-start"
					className="wordpress-migration-page__top-bar"
				>
					<MigrationLogo />
					{ back && (
						<Button
							__next40pxDefaultSize
							size="compact"
							variant="tertiary"
							icon={ isRTL() ? chevronRight : chevronLeft }
							disabled={ back.disabled }
							onClick={ back.onClick }
							href={ back.href }
						>
							{ back.label }
						</Button>
					) }
					{ topAction && <div className="wordpress-migration-page__top-action">{ topAction }</div> }
				</Stack>
				<main className="wordpress-migration-split__content">
					<Stack direction="column" gap="xl">
						<Stack direction="column" gap="md">
							<Heading level={ 1 } className="wordpress-migration-split__title">
								{ title }
							</Heading>
							{ description && <Text>{ description }</Text> }
						</Stack>
						{ children }
					</Stack>
				</main>
			</div>
			{ sourceAddress && (
				<aside className="wordpress-migration-split__panel" aria-hidden="true">
					<div className="wordpress-migration-split__frame">
						<div className="wordpress-migration-split__address">{ sourceAddress }</div>
						<SourceScreenshot sourceAddress={ sourceAddress } />
					</div>
				</aside>
			) }
		</div>
	);
}

/**
 * The logo and name that stand in for the dashboard's sidebar and omnibar.
 */
export function MigrationLogo() {
	return (
		<Stack gap="xs" align="center" justify="flex-start">
			<WordPressLogo size={ 24 } className="wordpress-migration-page__logo" />
			<span className="wordpress-migration-page__wordmark">{ __( 'WordPress.com' ) }</span>
		</Stack>
	);
}

/**
 * A migration state that isn't laid out in two columns, in a column of its own under the logo.
 */
export function MigrationPage( { children }: { children: React.ReactNode } ) {
	return (
		<div className="wordpress-migration-page">
			<Stack className="wordpress-migration-page__top-bar">
				<MigrationLogo />
			</Stack>
			<div className="wordpress-migration__page">{ children }</div>
		</div>
	);
}
